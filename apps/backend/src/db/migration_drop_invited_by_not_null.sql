-- Remove the NOT NULL constraint from the invited_by column
ALTER TABLE invitations 
ALTER COLUMN invited_by DROP NOT NULL;