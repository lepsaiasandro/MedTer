namespace backend.Dtos;

public record RegisterTrainingCenterDto(
    string Email,
    string Password,
    string Name,
    string? Description,
    string? City,
    string? Phone,
    string? ProfilePhotoUrl = null);

public record RegisterDoctorDto(
    string Email,
    string Password,
    string FirstName,
    string LastName,
    string? Specialty,
    string? City,
    string? Phone,
    string? ProfilePhotoUrl = null);

public record LoginDto(string Email, string Password);

public record ChangePasswordDto(string CurrentPassword, string NewPassword);

public record ForgotPasswordDto(string Email);

public record ResetPasswordDto(string Email, string? Token, string NewPassword, string? Code = null);

public record VerifyEmailDto(string Email, string Code);

public record ResendEmailCodeDto(string Email);

public record AuthResponseDto(
    string Token,
    string UserId,
    string DisplayName,
    string Role,
    string? ProfilePhotoUrl = null);

public record RegisterPendingDto(
    string Message,
    string Email,
    string Role,
    bool RequiresEmailCode = false,
    string? DevCode = null,
    bool EmailSent = true);

/// <summary>Email code accepted, but an admin still has to approve the account.</summary>
public record EmailVerifiedPendingDto(string Message, bool PendingApproval = true);

/// <summary>Returned on login when the account cannot sign in yet.</summary>
public record LoginBlockedDto(
    string Message,
    string Status,
    string? RejectionReason = null,
    string AppealEmail = "info.medter@gmail.com");

public record PendingUserDto(
    string Id,
    string Email,
    string DisplayName,
    string Role,
    string? City,
    string? Phone,
    string? Specialty,
    DateTime CreatedAt,
    bool IsApproved = false,
    string VerificationStatus = "Pending",
    string? ProfilePhotoUrl = null,
    string? RejectionReason = null);

public record AdminUserDto(
    string Id,
    string Email,
    string DisplayName,
    string Role,
    string? City,
    string? Phone,
    string? Specialty,
    bool IsApproved,
    DateTime CreatedAt,
    string VerificationStatus = "Pending",
    string? ProfilePhotoUrl = null,
    string? RejectionReason = null);

public record UpdatePhotoDto(string? ProfilePhotoUrl);

public record AppSettingsDto(
    bool UserVerificationEnabled,
    bool AnnouncementVerificationEnabled);

public record UpdateAppSettingsDto(
    bool? UserVerificationEnabled = null,
    bool? AnnouncementVerificationEnabled = null);

public record CenterVerificationSettingsDto(
    bool AnnouncementVerificationEnabled,
    bool GlobalAnnouncementVerificationEnabled);

public record UpdateCenterVerificationDto(bool AnnouncementVerificationEnabled);
