-- Jadwal asesmen yang diajukan asesi (1:1 ke permohonan).
CREATE TABLE IF NOT EXISTS assessment_schedules (
    id             varchar(32)     PRIMARY KEY,
    application_id varchar(32)     NOT NULL,
    is_online      boolean         NOT NULL,             -- true = ONLINE, false = OFFLINE
    scheduled_date date            NOT NULL,             -- tanggal yang diajukan asesi
    tuk_id         varchar(32),                          -- TUK mandiri (opsional; kosong bila online)
    created_at     timestamptz     NOT NULL DEFAULT now(),
    updated_at     timestamptz     NOT NULL DEFAULT now(),
    CONSTRAINT uq_assessment_schedules_application UNIQUE (application_id),
    CONSTRAINT fk_assessment_schedules_application FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_schedules_tuk FOREIGN KEY (tuk_id)
        REFERENCES tuks (id) ON DELETE SET NULL
);

DROP TRIGGER IF EXISTS trg_assessment_schedules_updated_at ON assessment_schedules;
CREATE TRIGGER trg_assessment_schedules_updated_at
BEFORE UPDATE ON assessment_schedules
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Pencarian penugasan aktif per asesor pada tanggal jadwal.
CREATE INDEX IF NOT EXISTS idx_assessment_schedules_scheduled_date ON assessment_schedules (scheduled_date);
