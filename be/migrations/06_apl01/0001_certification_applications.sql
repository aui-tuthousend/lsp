-- FR-APL-01: Pendaftaran & Permohonan Sertifikasi Kompetensi.
--
-- Header permohonan APL-01 (1 baris = 1 pengajuan asesi).
CREATE TABLE IF NOT EXISTS certification_applications (
    id                 varchar(32)        PRIMARY KEY,          -- short uuid, digenerate di Go
    user_id            varchar(32)        NOT NULL,             -- asesi pemohon
    code               varchar(50)        NOT NULL,             -- kode permohonan, mis. 'APL01-2025-0001'
    status             application_status NOT NULL DEFAULT 'DRAFT',
    current_step       smallint           NOT NULL DEFAULT 1,   -- step terakhir untuk resume draft (1..4)
    submitted_at       timestamptz,                             -- saat asesi submit (DRAFT -> SUBMITTED)
    verified_by        varchar(32),                             -- admin LSP yang memverifikasi
    verified_at        timestamptz,
    verification_note  text,                                    -- catatan verifikasi (APPROVED/REJECTED)
    asesor_id          varchar(32),                             -- asesor hasil plotting
    asesor_assigned_at timestamptz,
    created_at         timestamptz        NOT NULL DEFAULT now(),
    updated_at         timestamptz        NOT NULL DEFAULT now(),
    deleted_at         timestamptz,
    CONSTRAINT uq_certification_applications_code     UNIQUE (code),
    CONSTRAINT fk_certification_applications_user     FOREIGN KEY (user_id)     REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_certification_applications_verifier FOREIGN KEY (verified_by) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_certification_applications_asesor   FOREIGN KEY (asesor_id)   REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT ck_certification_applications_step CHECK (current_step BETWEEN 1 AND 4)
);

DROP TRIGGER IF EXISTS trg_certification_applications_updated_at ON certification_applications;
CREATE TRIGGER trg_certification_applications_updated_at
BEFORE UPDATE ON certification_applications
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Daftar permohonan milik asesi (beranda / resume draft) — hanya yang belum dihapus.
CREATE INDEX IF NOT EXISTS idx_certification_applications_user ON certification_applications (user_id, created_at DESC) WHERE deleted_at IS NULL;
-- Daftar verifikasi admin per status.
CREATE INDEX IF NOT EXISTS idx_certification_applications_status ON certification_applications (status, created_at DESC) WHERE deleted_at IS NULL;
-- Daftar penugasan per asesor.
CREATE INDEX IF NOT EXISTS idx_certification_applications_asesor ON certification_applications (asesor_id) WHERE asesor_id IS NOT NULL;
