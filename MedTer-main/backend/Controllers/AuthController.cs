using System.Collections.Concurrent;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using backend.Data;
using backend.Dtos;
using backend.Models;
using backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace backend.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private const int CodeLifetimeMinutes = 15;
    private const int ResendCooldownSeconds = 60;
    private const int MaxCodeAttempts = 5;
    private static readonly ConcurrentDictionary<string, DateTime> ForgotSentUtc = new();
    private static readonly ConcurrentDictionary<string, ResetCodeState> ResetCodes = new();

    private sealed class ResetCodeState
    {
        public required string CodeHash { get; init; }
        public required string Token { get; init; }
        public required string Code { get; init; }
        public DateTime ExpiresUtc { get; init; }
        public int Attempts { get; set; }
    }

    private readonly UserManager<ApplicationUser> _users;
    private readonly TokenService _tokens;
    private readonly IConfiguration _config;
    private readonly AppDbContext _db;
    private readonly IEmailSender _email;
    private readonly IHostEnvironment _env;
    private readonly ILogger<AuthController> _logger;

    public AuthController(
        UserManager<ApplicationUser> users,
        TokenService tokens,
        IConfiguration config,
        AppDbContext db,
        IEmailSender email,
        IHostEnvironment env,
        ILogger<AuthController> logger)
    {
        _users = users;
        _tokens = tokens;
        _config = config;
        _db = db;
        _email = email;
        _env = env;
        _logger = logger;
    }

    private string AppealEmail =>
        _config["Email:AppealTo"]
        ?? _config["Email:From"]
        ?? "info.medter@gmail.com";

    private static string? NormalizePhoto(string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) return null;
        var trimmed = url.Trim();
        if (trimmed.Length > 2_500_000)
            throw new InvalidOperationException("Profile photo is too large (max ~1.8MB).");
        return trimmed;
    }

    /// <summary>
    /// An account that never finished email verification would block its email forever
    /// (login says "confirm your email", but there is no code screen to do it).
    /// Replace such an account so the person can register again and get a new code.
    /// Returns a result to send back when registration must stop, or null to continue.
    /// </summary>
    private async Task<IActionResult?> ReplaceUnconfirmedAccountAsync(string email)
    {
        var existing = await _users.FindByEmailAsync(email.Trim());
        if (existing is null || existing.EmailConfirmed || existing.Role == UserRole.Admin)
            return null; // confirmed accounts are rejected as duplicates by CreateAsync

        if (existing.EmailVerificationSentUtc is not null
            && existing.EmailVerificationSentUtc.Value.AddSeconds(ResendCooldownSeconds) > DateTime.UtcNow)
        {
            return StatusCode(StatusCodes.Status429TooManyRequests, new
            {
                message = "A code was just sent to this email. Wait a minute before registering again."
            });
        }

        var doctor = await _db.DoctorProfiles.FirstOrDefaultAsync(p => p.UserId == existing.Id);
        if (doctor is not null) _db.DoctorProfiles.Remove(doctor);
        var center = await _db.TrainingCenterProfiles.FirstOrDefaultAsync(p => p.UserId == existing.Id);
        if (center is not null) _db.TrainingCenterProfiles.Remove(center);
        await _db.SaveChangesAsync();

        var deleted = await _users.DeleteAsync(existing);
        if (!deleted.Succeeded)
            return BadRequest(deleted.Errors.Select(e => e.Description));

        return null;
    }

    private async Task ApplyRegistrationVerification(ApplicationUser user)
    {
        var settings = await VerificationSettings.GetAsync(_db);
        user.SetVerification(settings.UserVerificationEnabled
            ? VerificationStatus.Pending
            : VerificationStatus.Approved);
    }

    [HttpPost("register/training-center")]
    public async Task<IActionResult> RegisterTrainingCenter(RegisterTrainingCenterDto dto)
    {
        var replaced = await ReplaceUnconfirmedAccountAsync(dto.Email);
        if (replaced is not null) return replaced;

        string? photo;
        try { photo = NormalizePhoto(dto.ProfilePhotoUrl); }
        catch (InvalidOperationException ex) { return BadRequest(new[] { ex.Message }); }

        var user = new ApplicationUser
        {
            UserName = dto.Email,
            Email = dto.Email,
            Role = UserRole.TrainingCenter,
            DisplayName = dto.Name,
            ProfilePhotoUrl = photo,
            CreatedAt = DateTime.UtcNow,
            TrainingCenterProfile = new TrainingCenterProfile
            {
                Name = dto.Name,
                Description = dto.Description,
                City = dto.City,
                Phone = dto.Phone,
                AnnouncementVerificationEnabled = true
            }
        };
        await ApplyRegistrationVerification(user);

        var result = await _users.CreateAsync(user, dto.Password);
        if (!result.Succeeded)
            return BadRequest(result.Errors.Select(e => e.Description));

        return await SendCodeResponse(user);
    }

    [HttpPost("register/doctor")]
    public async Task<IActionResult> RegisterDoctor(RegisterDoctorDto dto)
    {
        var replaced = await ReplaceUnconfirmedAccountAsync(dto.Email);
        if (replaced is not null) return replaced;

        string? photo;
        try { photo = NormalizePhoto(dto.ProfilePhotoUrl); }
        catch (InvalidOperationException ex) { return BadRequest(new[] { ex.Message }); }

        var user = new ApplicationUser
        {
            UserName = dto.Email,
            Email = dto.Email,
            Role = UserRole.Doctor,
            DisplayName = $"{dto.FirstName} {dto.LastName}".Trim(),
            ProfilePhotoUrl = photo,
            CreatedAt = DateTime.UtcNow,
            DoctorProfile = new DoctorProfile
            {
                FirstName = dto.FirstName,
                LastName = dto.LastName,
                Specialty = dto.Specialty,
                City = dto.City,
                Phone = dto.Phone
            }
        };
        await ApplyRegistrationVerification(user);

        var result = await _users.CreateAsync(user, dto.Password);
        if (!result.Succeeded)
            return BadRequest(result.Errors.Select(e => e.Description));

        return await SendCodeResponse(user);
    }

    [HttpPost("verify-email")]
    public async Task<IActionResult> VerifyEmail(VerifyEmailDto dto)
    {
        var user = await _users.FindByEmailAsync(dto.Email.Trim());
        if (user is null || user.EmailConfirmed)
            return BadRequest(new { message = "Invalid or expired code." });

        if (user.EmailVerificationAttempts >= MaxCodeAttempts
            || user.EmailVerificationCodeHash is null
            || user.EmailVerificationCodeExpiresUtc is null
            || user.EmailVerificationCodeExpiresUtc < DateTime.UtcNow)
        {
            return BadRequest(new { message = "Invalid or expired code. Request a new one." });
        }

        var code = new string((dto.Code ?? "").Where(char.IsDigit).ToArray());
        var hash = HashCode(user.Id, code);
        if (!CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(hash),
                Encoding.UTF8.GetBytes(user.EmailVerificationCodeHash)))
        {
            user.EmailVerificationAttempts++;
            await _users.UpdateAsync(user);
            return BadRequest(new { message = "Invalid or expired code." });
        }

        user.EmailConfirmed = true;
        user.EmailVerificationCodeHash = null;
        user.EmailVerificationCodeExpiresUtc = null;
        user.EmailVerificationAttempts = 0;
        await _users.UpdateAsync(user);

        if (!user.IsApproved && user.Role != UserRole.Admin)
        {
            return Ok(new EmailVerifiedPendingDto(
                "Email confirmed. An administrator still has to approve your account before you can sign in."));
        }

        return Ok(Respond(user));
    }

    [HttpPost("resend-email-code")]
    public async Task<IActionResult> ResendEmailCode(ResendEmailCodeDto dto)
    {
        var user = await _users.FindByEmailAsync(dto.Email.Trim());
        if (user is null || user.EmailConfirmed)
            return Ok(new { message = "If this account still needs a code, a new one was sent." });

        if (user.EmailVerificationSentUtc is not null
            && user.EmailVerificationSentUtc.Value.AddSeconds(ResendCooldownSeconds) > DateTime.UtcNow)
        {
            return StatusCode(StatusCodes.Status429TooManyRequests, new
            {
                message = "Wait a minute before requesting another code."
            });
        }

        var (code, sent) = await IssueCodeAsync(user);
        return Ok(new
        {
            message = sent
                ? "A new code was sent."
                : "The email could not be sent. Check the mail settings and try again.",
            devCode = _env.IsDevelopment() ? code : null,
            emailSent = sent
        });
    }

    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginDto dto)
    {
        var user = await _users.FindByEmailAsync(dto.Email);
        if (user is null || !await _users.CheckPasswordAsync(user, dto.Password))
            return Unauthorized(new { message = "Invalid email or password" });

        if (user.Role == UserRole.Admin)
            return Ok(Respond(user));

        if (!user.EmailConfirmed)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new LoginBlockedDto(
                "Confirm your email with the 6-digit code we sent.",
                "EmailUnconfirmed",
                null,
                AppealEmail));
        }

        // Migrate legacy rows that only have IsApproved.
        if (user.VerificationStatus == VerificationStatus.Pending && user.IsApproved)
            user.SetVerification(VerificationStatus.Approved);

        if (user.VerificationStatus != VerificationStatus.Approved)
        {
            var (message, status) = user.VerificationStatus switch
            {
                VerificationStatus.Rejected => (
                    "Your registration was rejected. You can appeal by email.",
                    "Rejected"),
                VerificationStatus.Suspended => (
                    "Your account has been suspended. Contact support by email to appeal.",
                    "Suspended"),
                _ => (
                    "Your account is pending administrator approval.",
                    "Pending")
            };

            return StatusCode(StatusCodes.Status403Forbidden, new LoginBlockedDto(
                message,
                status,
                user.RejectionReason,
                AppealEmail));
        }

        return Ok(Respond(user));
    }

    [Authorize]
    [HttpPost("change-password")]
    public async Task<IActionResult> ChangePassword(ChangePasswordDto dto)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var user = userId is null ? null : await _users.FindByIdAsync(userId);
        if (user is null) return Unauthorized();

        var current = dto.CurrentPassword ?? "";
        var next = dto.NewPassword ?? "";
        if (next.Length < 6)
            return BadRequest(new { message = "Password must be at least 6 characters." });

        if (string.Equals(current, next, StringComparison.Ordinal))
            return BadRequest(new { message = "New password must be different from the current password." });

        var result = await _users.ChangePasswordAsync(user, current, next);
        if (!result.Succeeded)
            return BadRequest(new { message = result.Errors.First().Description });

        return Ok(new { message = "Password changed." });
    }

    [HttpPost("forgot-password")]
    public async Task<IActionResult> ForgotPassword(ForgotPasswordDto dto)
    {
        const string generic = "If an account exists for this email, a reset code was sent.";
        var email = (dto.Email ?? "").Trim();
        var user = string.IsNullOrWhiteSpace(email) ? null : await _users.FindByEmailAsync(email);
        if (user?.Email is null)
            return Ok(new { message = generic, emailSent = true });

        var key = user.Email.Trim().ToLowerInvariant();
        if (ForgotSentUtc.TryGetValue(key, out var lastSentUtc) && lastSentUtc.AddSeconds(ResendCooldownSeconds) > DateTime.UtcNow)
        {
            var existing = ResetCodes.TryGetValue(key, out var pending) && pending.ExpiresUtc > DateTime.UtcNow
                ? pending
                : null;
            return Ok(new
            {
                message = generic,
                emailSent = true,
                cooldown = true,
                devCode = _env.IsDevelopment() ? existing?.Code : null
            });
        }

        var token = await _users.GeneratePasswordResetTokenAsync(user);
        var code = RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
        ResetCodes[key] = new ResetCodeState
        {
            CodeHash = HashCode(user.Id, code),
            Token = token,
            Code = code,
            ExpiresUtc = DateTime.UtcNow.AddMinutes(CodeLifetimeMinutes),
            Attempts = 0
        };

        var origin = (_config["Stripe:PublicAppUrl"] ?? "http://localhost:5173").TrimEnd('/');
        var encodedToken = WebEncoders.Base64UrlEncode(Encoding.UTF8.GetBytes(token));
        var link = $"{origin}/reset-password?email={Uri.EscapeDataString(user.Email)}&token={Uri.EscapeDataString(encodedToken)}";
        ForgotSentUtc[key] = DateTime.UtcNow;

        var emailSent = false;
        try
        {
            await _email.SendAsync(
                user.Email,
                "MedTer password reset",
                $"პაროლის აღსადგენად შეიყვანე კოდი {code} (15 წუთი).\nან გახსენი ბმული:\n{link}\n\nYour MedTer password reset code is {code}. It expires in {CodeLifetimeMinutes} minutes.\nOr open this link:\n{link}");
            emailSent = true;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Could not send password reset email to {Email}", user.Email);
            ForgotSentUtc.TryRemove(key, out _);
        }

        var reveal = _env.IsDevelopment();
        return Ok(new
        {
            message = generic,
            resetToken = reveal ? encodedToken : null,
            devResetUrl = reveal ? link : null,
            devCode = reveal ? code : null,
            emailSent
        });
    }

    [HttpPost("reset-password")]
    public async Task<IActionResult> ResetPassword(ResetPasswordDto dto)
    {
        var email = (dto.Email ?? "").Trim();
        var user = string.IsNullOrWhiteSpace(email) ? null : await _users.FindByEmailAsync(email);
        if (user?.Email is null)
            return BadRequest(new { message = "Invalid or expired reset link." });

        var next = dto.NewPassword ?? "";
        if (next.Length < 6)
            return BadRequest(new { message = "Password must be at least 6 characters." });

        var key = user.Email.Trim().ToLowerInvariant();
        string? token = string.IsNullOrWhiteSpace(dto.Token) ? null : dto.Token.Trim();
        var usedCode = false;

        if (token is null)
        {
            var code = new string((dto.Code ?? "").Where(char.IsDigit).ToArray());
            if (code.Length != 6
                || !ResetCodes.TryGetValue(key, out var state)
                || state.ExpiresUtc < DateTime.UtcNow
                || state.Attempts >= MaxCodeAttempts)
            {
                return BadRequest(new { message = "Invalid or expired reset code." });
            }

            var hash = HashCode(user.Id, code);
            if (!CryptographicOperations.FixedTimeEquals(
                    Encoding.UTF8.GetBytes(hash),
                    Encoding.UTF8.GetBytes(state.CodeHash)))
            {
                state.Attempts++;
                return BadRequest(new { message = "Invalid or expired reset code." });
            }

            token = state.Token;
            usedCode = true;
        }

        var result = await TryResetPasswordAsync(user, token, next);
        if (!result.Succeeded)
        {
            var passwordError = result.Errors.FirstOrDefault(e =>
                !string.Equals(e.Code, "InvalidToken", StringComparison.OrdinalIgnoreCase));
            if (passwordError is not null)
                return BadRequest(new { message = passwordError.Description });

            return BadRequest(new
            {
                message = usedCode ? "Invalid or expired reset code." : "Invalid or expired reset link."
            });
        }

        ForgotSentUtc.TryRemove(key, out _);
        ResetCodes.TryRemove(key, out _);
        return Ok(new { message = "Password updated. You can sign in." });
    }

    private async Task<IdentityResult> TryResetPasswordAsync(ApplicationUser user, string incoming, string newPassword)
    {
        IdentityResult? last = null;
        foreach (var candidate in ResetTokenCandidates(incoming))
        {
            last = await _users.ResetPasswordAsync(user, candidate, newPassword);
            if (last.Succeeded)
                return last;
            if (last.Errors.Any(e => !string.Equals(e.Code, "InvalidToken", StringComparison.OrdinalIgnoreCase)))
                return last;
        }

        return last ?? IdentityResult.Failed(new IdentityError { Code = "InvalidToken", Description = "Invalid token." });
    }

    private static IEnumerable<string> ResetTokenCandidates(string incoming)
    {
        var raw = (incoming ?? "").Trim();
        if (raw.Length == 0)
            yield break;

        var seen = new HashSet<string>(StringComparer.Ordinal);
        void Add(string value)
        {
            if (!string.IsNullOrWhiteSpace(value))
                seen.Add(value);
        }

        Add(raw);
        Add(raw.Replace(' ', '+'));

        foreach (var value in seen.ToArray())
        {
            string? decoded = null;
            try
            {
                decoded = Encoding.UTF8.GetString(WebEncoders.Base64UrlDecode(value));
            }
            catch
            {
                // The value may already be the Identity token.
            }
            if (!string.IsNullOrWhiteSpace(decoded))
                Add(decoded);
        }

        foreach (var value in seen)
            yield return value;
    }

    private async Task<IActionResult> SendCodeResponse(ApplicationUser user)
    {
        var (code, sent) = await IssueCodeAsync(user);
        return Ok(new RegisterPendingDto(
            sent
                ? "We sent a 6-digit code to your email. Enter it to verify the address."
                : "The account was created, but the verification email could not be sent.",
            user.Email!,
            user.Role.ToString(),
            RequiresEmailCode: true,
            DevCode: _env.IsDevelopment() ? code : null,
            EmailSent: sent));
    }

    private async Task<(string Code, bool Sent)> IssueCodeAsync(ApplicationUser user)
    {
        var code = RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
        user.EmailConfirmed = false;
        user.EmailVerificationCodeHash = HashCode(user.Id, code);
        user.EmailVerificationCodeExpiresUtc = DateTime.UtcNow.AddMinutes(CodeLifetimeMinutes);
        user.EmailVerificationSentUtc = DateTime.UtcNow;
        user.EmailVerificationAttempts = 0;
        await _users.UpdateAsync(user);

        try
        {
            await _email.SendAsync(
                user.Email!,
                "MedTer verification code",
                $"Your MedTer verification code is {code}. It expires in {CodeLifetimeMinutes} minutes.");
            return (code, true);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Could not send verification email to {Email}", user.Email);
            return (code, false);
        }
    }

    private static string HashCode(string userId, string code) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{userId}:{code}")));

    private AuthResponseDto Respond(ApplicationUser user) =>
        new(_tokens.CreateToken(user), user.Id, user.DisplayName, user.Role.ToString(), user.ProfilePhotoUrl);
}
