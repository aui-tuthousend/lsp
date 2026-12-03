-- ============================================================================
-- MASTER: Instrumen Asesmen (IA.01..IA.11) & Potensi Asesi.
-- Dikelola Admin; sama untuk semua pengajuan.
-- ============================================================================
CREATE TABLE asesi_potentials (
    id         varchar(32) PRIMARY KEY,
    code       varchar(50) NOT NULL,     -- mis. 'pelatihan_telusur'
    label      text        NOT NULL,
    sort_order smallint    NOT NULL DEFAULT 0,
    is_active  boolean     NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_asesi_potentials_code UNIQUE (code)
);

CREATE TABLE instruments_assessment (
    id         varchar(32) PRIMARY KEY,
    code       varchar(20) NOT NULL,     -- 'IA.01'..'IA.11'
    name       text        NOT NULL,     -- mis. "Ceklis Observasi"
    sort_order smallint    NOT NULL DEFAULT 0,
    is_active  boolean     NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_instruments_assessment_code UNIQUE (code)
);

-- M:N potensi asesi <-> instrumen asesmen (tiap potensi punya IA sendiri).
CREATE TABLE asesi_potential_instrument_assessments (
    asesi_potential_id varchar(32) NOT NULL,
    instrument_id      varchar(32) NOT NULL,
    sort_order         smallint    NOT NULL DEFAULT 0,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_asesi_potential_instrument_assessments PRIMARY KEY (asesi_potential_id, instrument_id),
    CONSTRAINT fk_asesi_potential_instrument_assessments_potential FOREIGN KEY (asesi_potential_id)
        REFERENCES asesi_potentials (id) ON DELETE CASCADE,
    CONSTRAINT fk_asesi_potential_instrument_assessments_instrument FOREIGN KEY (instrument_id)
        REFERENCES instruments_assessment (id) ON DELETE CASCADE
);

-- Potensi Asesi yang ditetapkan ASESOR untuk pengajuan ini (multi-pilih).
CREATE TABLE assessment_plan_potentials (
    id                 varchar(32) PRIMARY KEY,
    assessment_plan_id varchar(32) NOT NULL,
    asesi_potential_id varchar(32) NOT NULL,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_assessment_plan_potentials UNIQUE (assessment_plan_id, asesi_potential_id),
    CONSTRAINT fk_assessment_plan_potentials_plan      FOREIGN KEY (assessment_plan_id)
        REFERENCES assessment_plans (id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_plan_potentials_potential FOREIGN KEY (asesi_potential_id)
        REFERENCES asesi_potentials (id) ON DELETE RESTRICT
);
CREATE INDEX idx_assessment_plan_potentials_potential ON assessment_plan_potentials (asesi_potential_id);
