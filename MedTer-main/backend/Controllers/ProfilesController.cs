using System.Security.Claims;
using backend.Data;
using backend.Dtos;
using backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace backend.Controllers;

[ApiController]
[Route("api/profiles")]
public class ProfilesController : ControllerBase
{
    private readonly AppDbContext _db;

    public ProfilesController(AppDbContext db) => _db = db;

    private string? MyId => User.FindFirstValue(ClaimTypes.NameIdentifier);

    [HttpGet]
    [AllowAnonymous]
    public async Task<IActionResult> List([FromQuery] string? q, [FromQuery] string? role)
    {
        var query = _db.Users
            .AsNoTracking()
            .Where(u => u.IsApproved && (u.Role == UserRole.Doctor || u.Role == UserRole.TrainingCenter));

        if (string.Equals(role, "Doctor", StringComparison.OrdinalIgnoreCase))
            query = query.Where(u => u.Role == UserRole.Doctor);
        else if (string.Equals(role, "TrainingCenter", StringComparison.OrdinalIgnoreCase))
            query = query.Where(u => u.Role == UserRole.TrainingCenter);

        var users = await query
            .Select(u => new
            {
                u.Id,
                u.DisplayName,
                Role = u.Role.ToString(),
                City = u.Role == UserRole.Doctor ? u.DoctorProfile!.City : u.TrainingCenterProfile!.City,
                Specialty = u.DoctorProfile!.Specialty,
                Description = u.TrainingCenterProfile!.Description,
                u.ProfilePhotoUrl,
                u.CreatedAt,
            })
            .ToListAsync();

        var ids = users.Select(u => u.Id).ToList();
        var followerCounts = await _db.Follows
            .AsNoTracking()
            .Where(f => ids.Contains(f.FollowedUserId))
            .GroupBy(f => f.FollowedUserId)
            .Select(g => new { UserId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.UserId, x => x.Count);

        var followingCounts = await _db.Follows
            .AsNoTracking()
            .Where(f => ids.Contains(f.FollowerUserId))
            .GroupBy(f => f.FollowerUserId)
            .Select(g => new { UserId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.UserId, x => x.Count);

        var announcementCounts = await _db.Announcements
            .AsNoTracking()
            .Where(a => a.Status == "Published" && ids.Contains(a.CenterUserId))
            .GroupBy(a => a.CenterUserId)
            .Select(g => new { UserId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.UserId, x => x.Count);

        HashSet<string>? following = null;
        var myId = MyId;
        if (!string.IsNullOrEmpty(myId))
        {
            following = (await _db.Follows
                .AsNoTracking()
                .Where(f => f.FollowerUserId == myId)
                .Select(f => f.FollowedUserId)
                .ToListAsync()).ToHashSet();
        }

        var needle = (q ?? "").Trim();
        var result = users
            .Where(u =>
            {
                if (needle.Length == 0) return true;
                return Contains(u.DisplayName, needle)
                    || Contains(u.City, needle)
                    || Contains(u.Specialty, needle)
                    || Contains(u.Description, needle)
                    || Contains(u.Role, needle);
            })
            .OrderBy(u => u.DisplayName)
            .Select(u => new PublicProfileDto(
                u.Id,
                u.DisplayName,
                u.Role,
                u.City,
                u.Specialty,
                u.Description,
                u.ProfilePhotoUrl,
                followerCounts.GetValueOrDefault(u.Id),
                followingCounts.GetValueOrDefault(u.Id),
                following != null && following.Contains(u.Id),
                announcementCounts.GetValueOrDefault(u.Id),
                u.CreatedAt));

        return Ok(result);
    }

    [HttpGet("{id}")]
    [AllowAnonymous]
    public async Task<IActionResult> Get(string id)
    {
        var dto = await LoadPublicAsync(id);
        return dto is null ? NotFound() : Ok(dto);
    }

    [HttpGet("{id}/followers")]
    [AllowAnonymous]
    public async Task<IActionResult> Followers(string id)
    {
        if (!await ExistsPublicAsync(id)) return NotFound();
        var followerIds = await _db.Follows.AsNoTracking()
            .Where(f => f.FollowedUserId == id)
            .OrderByDescending(f => f.CreatedAt)
            .Select(f => f.FollowerUserId)
            .ToListAsync();
        return Ok(await LoadPublicManyAsync(followerIds));
    }

    [HttpGet("{id}/following")]
    [AllowAnonymous]
    public async Task<IActionResult> Following(string id)
    {
        if (!await ExistsPublicAsync(id)) return NotFound();
        var followedIds = await _db.Follows.AsNoTracking()
            .Where(f => f.FollowerUserId == id)
            .OrderByDescending(f => f.CreatedAt)
            .Select(f => f.FollowedUserId)
            .ToListAsync();
        return Ok(await LoadPublicManyAsync(followedIds));
    }

    [Authorize]
    [HttpPost("{id}/follow")]
    public async Task<IActionResult> Follow(string id)
    {
        var myId = MyId;
        if (string.IsNullOrEmpty(myId)) return Unauthorized();
        if (myId == id) return BadRequest("Cannot follow yourself.");

        var me = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == myId);
        if (me is null || !me.IsApproved || me.Role == UserRole.Admin)
            return Forbid();

        var target = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id);
        if (target is null || !target.IsApproved || target.Role == UserRole.Admin)
            return NotFound();

        var existing = await _db.Follows.FirstOrDefaultAsync(f => f.FollowerUserId == myId && f.FollowedUserId == id);
        if (existing is null)
        {
            _db.Follows.Add(new Follow { FollowerUserId = myId, FollowedUserId = id });
            var link = target.Role == UserRole.TrainingCenter ? $"/centers/{myId}" : $"/profiles/{myId}";
            _db.Notifications.Add(new Notification
            {
                UserId = id,
                Text = $"{me.DisplayName} დაგაფოლოვა.",
                LinkUrl = link
            });
            await _db.SaveChangesAsync();
        }

        return Ok(await FollowStateAsync(id, myId));
    }

    [Authorize]
    [HttpDelete("{id}/follow")]
    public async Task<IActionResult> Unfollow(string id)
    {
        var myId = MyId;
        if (string.IsNullOrEmpty(myId)) return Unauthorized();

        var existing = await _db.Follows.FirstOrDefaultAsync(f => f.FollowerUserId == myId && f.FollowedUserId == id);
        if (existing is not null)
        {
            _db.Follows.Remove(existing);
            await _db.SaveChangesAsync();
        }

        return Ok(await FollowStateAsync(id, myId));
    }

    private async Task<bool> ExistsPublicAsync(string id) =>
        await _db.Users.AsNoTracking().AnyAsync(u =>
            u.Id == id && u.IsApproved && (u.Role == UserRole.Doctor || u.Role == UserRole.TrainingCenter));

    private async Task<PublicProfileDto?> LoadPublicAsync(string id)
    {
        var list = await LoadPublicManyAsync([id]);
        return list.FirstOrDefault();
    }

    private async Task<List<PublicProfileDto>> LoadPublicManyAsync(IReadOnlyList<string> ids)
    {
        if (ids.Count == 0) return [];

        var users = await _db.Users
            .AsNoTracking()
            .Where(u => ids.Contains(u.Id) && u.IsApproved && (u.Role == UserRole.Doctor || u.Role == UserRole.TrainingCenter))
            .Select(u => new
            {
                u.Id,
                u.DisplayName,
                Role = u.Role.ToString(),
                City = u.Role == UserRole.Doctor ? u.DoctorProfile!.City : u.TrainingCenterProfile!.City,
                Specialty = u.DoctorProfile!.Specialty,
                Description = u.TrainingCenterProfile!.Description,
                u.ProfilePhotoUrl,
                u.CreatedAt,
            })
            .ToListAsync();

        var foundIds = users.Select(u => u.Id).ToList();
        var followerCounts = await _db.Follows.AsNoTracking()
            .Where(f => foundIds.Contains(f.FollowedUserId))
            .GroupBy(f => f.FollowedUserId)
            .Select(g => new { UserId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.UserId, x => x.Count);
        var followingCounts = await _db.Follows.AsNoTracking()
            .Where(f => foundIds.Contains(f.FollowerUserId))
            .GroupBy(f => f.FollowerUserId)
            .Select(g => new { UserId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.UserId, x => x.Count);
        var announcementCounts = await _db.Announcements.AsNoTracking()
            .Where(a => a.Status == "Published" && foundIds.Contains(a.CenterUserId))
            .GroupBy(a => a.CenterUserId)
            .Select(g => new { UserId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.UserId, x => x.Count);

        HashSet<string>? following = null;
        var myId = MyId;
        if (!string.IsNullOrEmpty(myId))
        {
            following = (await _db.Follows.AsNoTracking()
                .Where(f => f.FollowerUserId == myId && foundIds.Contains(f.FollowedUserId))
                .Select(f => f.FollowedUserId)
                .ToListAsync()).ToHashSet();
        }

        var byId = users.ToDictionary(u => u.Id);
        var result = new List<PublicProfileDto>();
        foreach (var id in ids)
        {
            if (!byId.TryGetValue(id, out var u)) continue;
            result.Add(new PublicProfileDto(
                u.Id,
                u.DisplayName,
                u.Role,
                u.City,
                u.Specialty,
                u.Description,
                u.ProfilePhotoUrl,
                followerCounts.GetValueOrDefault(u.Id),
                followingCounts.GetValueOrDefault(u.Id),
                following != null && following.Contains(u.Id),
                announcementCounts.GetValueOrDefault(u.Id),
                u.CreatedAt));
        }
        return result;
    }

    private async Task<FollowStateDto> FollowStateAsync(string targetId, string myId)
    {
        var followers = await _db.Follows.CountAsync(f => f.FollowedUserId == targetId);
        var following = await _db.Follows.CountAsync(f => f.FollowerUserId == targetId);
        var isFollowing = await _db.Follows.AnyAsync(f => f.FollowerUserId == myId && f.FollowedUserId == targetId);
        return new FollowStateDto(isFollowing, followers, following);
    }

    private static bool Contains(string? value, string needle) =>
        !string.IsNullOrWhiteSpace(value)
        && value.Contains(needle, StringComparison.OrdinalIgnoreCase);
}
