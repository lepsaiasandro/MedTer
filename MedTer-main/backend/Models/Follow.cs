namespace backend.Models;

/// <summary>One user following another approved doctor or training center.</summary>
public class Follow
{
    public int Id { get; set; }

    public string FollowerUserId { get; set; } = string.Empty;
    public ApplicationUser? Follower { get; set; }

    public string FollowedUserId { get; set; } = string.Empty;
    public ApplicationUser? Followed { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
