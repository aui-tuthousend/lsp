-- M:N potensi asesi <-> instrumen asesmen (tiap potensi punya IA sendiri).
CREATE TABLE IF NOT EXISTS asesi_potential_instrument_assessments (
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
