using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;

namespace backend.Services;

public class GoogleTranslateService
{
    public const int MaxChars = 4000;
    private const int ChunkSize = 1400;
    private readonly IHttpClientFactory _http;
    private readonly IMemoryCache _cache;

    public GoogleTranslateService(IHttpClientFactory http, IMemoryCache cache)
    {
        _http = http;
        _cache = cache;
    }

    public async Task<(string Text, string? Detected)> TranslateAsync(string text, string target, CancellationToken ct)
    {
        var source = text ?? "";
        if (string.IsNullOrWhiteSpace(source))
            return (source, null);

        var cacheKey = $"gt:{target}:{source}";
        if (_cache.TryGetValue(cacheKey, out (string Text, string? Detected) cached))
            return cached;

        var chunks = Chunk(source);
        var translated = new List<string>(chunks.Count);
        string? detected = null;

        foreach (var chunk in chunks)
        {
            var (piece, lang) = await TranslateChunkAsync(chunk, target, ct);
            translated.Add(piece);
            detected ??= lang;
        }

        var result = (string.Concat(translated), detected);
        _cache.Set(cacheKey, result, TimeSpan.FromHours(12));
        return result;
    }

    private async Task<(string Text, string? Detected)> TranslateChunkAsync(string text, string target, CancellationToken ct)
    {
        var client = _http.CreateClient("google-translate");
        var url =
            "https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto" +
            $"&tl={Uri.EscapeDataString(target)}&q={Uri.EscapeDataString(text)}";

        using var res = await client.GetAsync(url, ct);
        var json = await res.Content.ReadAsStringAsync(ct);
        if (!res.IsSuccessStatusCode)
            throw new InvalidOperationException("Google Translate request failed.");

        return Parse(json, text);
    }

    private static (string Text, string? Detected) Parse(string json, string fallback)
    {
        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;
        if (root.ValueKind != JsonValueKind.Array || root.GetArrayLength() == 0)
            throw new InvalidOperationException("Unexpected Google Translate response.");

        var first = root[0];
        if (first.ValueKind == JsonValueKind.String)
            return (first.GetString() ?? fallback, null);

        if (first.ValueKind == JsonValueKind.Array && first.GetArrayLength() > 0)
        {
            var translated = first[0].ValueKind == JsonValueKind.String
                ? first[0].GetString()
                : null;
            var detected = first.GetArrayLength() > 1 && first[1].ValueKind == JsonValueKind.String
                ? first[1].GetString()
                : null;
            return (string.IsNullOrEmpty(translated) ? fallback : translated, detected);
        }

        throw new InvalidOperationException("Unexpected Google Translate response.");
    }

    private static List<string> Chunk(string text)
    {
        if (text.Length <= ChunkSize) return [text];

        var chunks = new List<string>();
        var remaining = text;
        while (remaining.Length > ChunkSize)
        {
            var window = remaining[..ChunkSize];
            var breakAt = window.LastIndexOfAny(['\n', '.', '!', '?', ' ']);
            if (breakAt < ChunkSize / 3) breakAt = ChunkSize - 1;
            var take = breakAt + 1;
            chunks.Add(remaining[..take]);
            remaining = remaining[take..];
        }
        if (remaining.Length > 0) chunks.Add(remaining);
        return chunks;
    }
}
