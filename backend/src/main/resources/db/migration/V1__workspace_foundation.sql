-- Account isolation and the sync protocol are implemented before exposing domain APIs.
CREATE TABLE user_account (
    id UUID PRIMARY KEY,
    email VARCHAR(320) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);
CREATE TABLE workspace_record (
    owner_id UUID NOT NULL REFERENCES user_account(id),
    id UUID NOT NULL,
    kind VARCHAR(32) NOT NULL CHECK (kind IN ('note','task','event','transaction','budget')),
    version BIGINT NOT NULL CHECK (version > 0),
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    deleted_at TIMESTAMPTZ,
    PRIMARY KEY (owner_id, id)
);
CREATE TABLE sync_receipt (
    owner_id UUID NOT NULL REFERENCES user_account(id),
    operation_id UUID NOT NULL,
    result JSONB NOT NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (owner_id, operation_id)
);
CREATE TABLE sync_change (
    sequence BIGSERIAL PRIMARY KEY,
    owner_id UUID NOT NULL REFERENCES user_account(id),
    record_id UUID NOT NULL,
    version BIGINT NOT NULL,
    payload JSONB NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sync_change_owner_cursor ON sync_change(owner_id, sequence);
CREATE INDEX workspace_record_owner_kind ON workspace_record(owner_id, kind) WHERE deleted_at IS NULL;
