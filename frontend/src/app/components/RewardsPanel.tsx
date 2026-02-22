import type { LeaderboardEntry, Reward, User } from "../types/domain";

type RewardsPanelProps = {
  user: User;
  rewards: Reward[];
  leaderboard: LeaderboardEntry[];
};

export function RewardsPanel({ user, rewards, leaderboard }: RewardsPanelProps) {
  return (
    <section className="grid grid-2">
      <article className="card">
        <h3 style={{ marginTop: 0 }}>My Rewards</h3>
        <p className="kv">Points: <strong>{user.rewardPoints}</strong></p>
        <p className="kv">Badges: {user.badges.length ? user.badges.join(", ") : "No badges yet"}</p>

        <div className="list" style={{ marginTop: "1rem" }}>
          {rewards.length === 0 && <p className="kv">No reward history yet.</p>}
          {rewards.map((reward) => (
            <div key={reward._id} className="card" style={{ padding: "0.7rem" }}>
              <strong>{reward.type === "points" ? `Points ${reward.value}` : `Badge ${reward.value}`}</strong>
              <p className="kv">{reward.description}</p>
            </div>
          ))}
        </div>
      </article>

      <article className="card">
        <h3 style={{ marginTop: 0 }}>Leaderboard</h3>
        <div className="list">
          {leaderboard.length === 0 && <p className="kv">No leaderboard data.</p>}
          {leaderboard.map((entry) => (
            <div key={entry.userId} className="card" style={{ padding: "0.7rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <strong>#{entry.rank} {entry.userName}</strong>
                <span>{entry.points} pts</span>
              </div>
              <p className="kv">Accepted reports: {entry.confirmedReports} | Trust score: {entry.trustScore}</p>
            </div>
          ))}
        </div>
      </article>
    </section>
  );
}
