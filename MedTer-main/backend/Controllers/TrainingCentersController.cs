using System.Security.Claims;
using backend.Data;
using backend.Dtos;
using backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace backend.Controllers;

[ApiController]
[Route("api/training-centers")]
public class TrainingCentersController : ControllerBase
{
    private readonly AppDbContext _db;

    public TrainingCentersController(AppDbContext db) => _db = db;

    private string? MyId => User.FindFirstValue(ClaimTypes.NameIdentifier);

    [HttpGet]
    [AllowAnonymous]
    public async Task<IActionResult> GetAll()
    {
        var now = DateTime.UtcNow;
        var centers = await _db.TrainingCenterProfiles
            .AsNoTracking()
            .Where(c => c.User!.IsApproved)
            .OrderBy(c => c.Name)
            .Select(c => new
            {
                c.UserId,
                c.Name,
                c.Description,
                c.City,
                c.Phone,
                AnnouncementCount = _db.Announcements.Count(a => a.CenterUserId == c.UserId && a.Status == "Published"),
                UpcomingCount = _db.Announcements.Count(a =>
                    a.CenterUserId == c.UserId
                    && a.Status == "Published"
                    && a.StartDate != null
                    && a.StartDate >= now),
            })
            .ToListAsync();

        var followerCounts = await _db.Follows
            .AsNoTracking()
            .GroupBy(f => f.FollowedUserId)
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

        var categoryRows = await _db.Announcements
            .AsNoTracking()
            .Where(a => a.Status == "Published" && a.Category != null && a.Category != "")
            .GroupBy(a => new { a.CenterUserId, a.Category })
            .Select(g => new { g.Key.CenterUserId, Category = g.Key.Category!, Count = g.Count() })
            .ToListAsync();

        var categoriesByCenter = categoryRows
            .GroupBy(r => r.CenterUserId)
            .ToDictionary(
                g => g.Key,
                g => (IReadOnlyList<string>)g.OrderByDescending(x => x.Count)
                    .ThenBy(x => x.Category)
                    .Select(x => x.Category)
                    .Take(6)
                    .ToList());

        var formatRows = await _db.Announcements
            .AsNoTracking()
            .Where(a => a.Status == "Published" && a.Format != null && a.Format != "")
            .GroupBy(a => new { a.CenterUserId, a.Format })
            .Select(g => new { g.Key.CenterUserId, Format = g.Key.Format! })
            .ToListAsync();

        var formatsByCenter = formatRows
            .GroupBy(r => r.CenterUserId)
            .ToDictionary(
                g => g.Key,
                g => (IReadOnlyList<string>)g.Select(x => x.Format).Distinct().ToList());

        var result = centers.Select(c => new TrainingCenterDto(
            c.UserId,
            c.Name,
            c.Description,
            c.City,
            c.Phone,
            0,
            0,
            null,
            c.AnnouncementCount,
            c.UpcomingCount,
            categoriesByCenter.TryGetValue(c.UserId, out var cats) ? cats : Array.Empty<string>(),
            formatsByCenter.TryGetValue(c.UserId, out var formats) ? formats : Array.Empty<string>(),
            followerCounts.GetValueOrDefault(c.UserId),
            following != null && following.Contains(c.UserId)
        ));

        return Ok(result);
    }
}
