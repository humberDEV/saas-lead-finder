-- Agency teams: up to 3 people (owner + 2) share one account: portfolio, clients,
-- quotes and the 250 monthly searches. Teammates join with an invite link.
-- Idempotent and additive: safe to run in production. The app degrades without it.

CREATE TABLE IF NOT EXISTS teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  invite_token text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- One team per person. The owner is not stored here (teams.owner_user_id).
CREATE TABLE IF NOT EXISTS team_members (
  team_id uuid NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (team_id, user_id)
);
CREATE INDEX IF NOT EXISTS team_members_team_idx ON team_members(team_id);

-- Who in the team takes care of each lead. NULL = nobody yet.
ALTER TABLE saved_leads ADD COLUMN IF NOT EXISTS assigned_to uuid REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS saved_leads_assigned_idx ON saved_leads(user_id, assigned_to);

-- Same lockdown as the rest: only the server (service_role) reads and writes.
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON teams, team_members FROM anon, authenticated;
GRANT ALL ON teams, team_members TO service_role;
