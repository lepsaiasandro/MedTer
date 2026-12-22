namespace backend.Dtos;

public record PublicProfileDto(
    string UserId,
    string DisplayName,
    string Role,
    string? City,
    string? Specialty,
    string? Description,
    string? ProfilePhotoUrl,
    int FollowersCount,
    int FollowingCount,
    bool IsFollowing,
    int AnnouncementCount,
    DateTime CreatedAt);

public record FollowStateDto(bool IsFollowing, int FollowersCount, int FollowingCount);
