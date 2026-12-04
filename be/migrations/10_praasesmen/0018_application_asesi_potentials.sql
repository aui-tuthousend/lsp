-- Potensi Asesi yang ditetapkan ASESOR untuk pengajuan ini (multi-pilih).
-- Ditautkan langsung ke permohonan (bukan ke rencana asesmen) agar independen.
CREATE TABLE IF NOT EXISTS application_asesi_potentials (
    id                 varchar(32) PRIMARY KEY,
    application_id     varchar(32) NOT NULL,
    asesi_potential_id varchar(32) NOT NULL,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_application_asesi_potentials UNIQUE (application_id, asesi_potential_id),
    CONSTRAINT fk_application_asesi_potentials_application FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_application_asesi_potentials_potential FOREIGN KEY (asesi_potential_id)
        REFERENCES asesi_potentials (id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_application_asesi_potentials_potential ON application_asesi_potentials (asesi_potential_id);
