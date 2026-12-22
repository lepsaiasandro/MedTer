namespace backend.Dtos;

public record TranslateRequest(string[]? Texts, string? Target);

public record TranslateResponse(string[] Texts, string? DetectedSource);
