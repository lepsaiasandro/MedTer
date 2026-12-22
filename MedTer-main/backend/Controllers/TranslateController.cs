using backend.Dtos;
using backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;

namespace backend.Controllers;

[ApiController]
[Route("api/translate")]
public class TranslateController : ControllerBase
{
    private static readonly HashSet<string> Targets = new(StringComparer.OrdinalIgnoreCase) { "ka", "en" };
    private readonly GoogleTranslateService _translate;
    private readonly IMemoryCache _cache;

    public TranslateController(GoogleTranslateService translate, IMemoryCache cache)
    {
        _translate = translate;
        _cache = cache;
    }

    /// <summary>Translate post text with Google Translate. Public so guests can read the feed.</summary>
    [HttpPost]
    [AllowAnonymous]
    public async Task<ActionResult<TranslateResponse>> Translate([FromBody] TranslateRequest req, CancellationToken ct)
    {
        var target = (req.Target ?? "").Trim().ToLowerInvariant();
        if (!Targets.Contains(target))
            return BadRequest(new { message = "Target language must be ka or en." });

        var texts = req.Texts ?? [];
        if (texts.Length == 0 || texts.Length > 4)
            return BadRequest(new { message = "Send between 1 and 4 texts." });

        var total = texts.Sum(t => t?.Length ?? 0);
        if (total > GoogleTranslateService.MaxChars)
            return BadRequest(new { message = "Text is too long to translate." });

        if (!AllowRequest())
            return StatusCode(StatusCodes.Status429TooManyRequests, new { message = "Too many translation requests." });

        try
        {
            var translated = new string[texts.Length];
            string? detected = null;
            for (var i = 0; i < texts.Length; i++)
            {
                var (text, lang) = await _translate.TranslateAsync(texts[i] ?? "", target, ct);
                translated[i] = text;
                detected ??= lang;
            }
            return Ok(new TranslateResponse(translated, detected));
        }
        catch (Exception)
        {
            return StatusCode(StatusCodes.Status502BadGateway, new { message = "Google Translate is unavailable right now." });
        }
    }

    private bool AllowRequest()
    {
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        var key = $"gt-rl:{ip}";
        var count = _cache.GetOrCreate(key, e =>
        {
            e.AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(1);
            return 0;
        });
        if (count >= 40) return false;
        _cache.Set(key, count + 1, TimeSpan.FromMinutes(1));
        return true;
    }
}
