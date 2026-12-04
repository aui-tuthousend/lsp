CREATE TABLE IF NOT EXISTS outbox_events (
    id             varchar(32) PRIMARY KEY,
    event_type     varchar(120) NOT NULL,
    aggregate_type varchar(80) NOT NULL,
    aggregate_id   varchar(32) NOT NULL,
    payload        jsonb NOT NULL,
    status         varchar(20) NOT NULL DEFAULT 'pending',
    attempts       integer NOT NULL DEFAULT 0,
    available_at   timestamptz NOT NULL DEFAULT now(),
    processed_at   timestamptz,
    error          text,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_outbox_events_updated_at ON outbox_events;
CREATE TRIGGER trg_outbox_events_updated_at
BEFORE UPDATE ON outbox_events
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_outbox_events_pending ON outbox_events (available_at, created_at) WHERE status = 'pending';
