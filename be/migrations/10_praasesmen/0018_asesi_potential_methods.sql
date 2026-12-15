-- Potensi asesi <-> metode asesmen (M:N). Standar BNSP: potensi asesi
-- tersambung ke METODE asesmen, bukan ke instrumen/IA.
CREATE TABLE IF NOT EXISTS asesi_potential_methods (
    asesi_potential_id   varchar(32) NOT NULL,
    assessment_method_id varchar(32) NOT NULL,
    sort_order           smallint    NOT NULL DEFAULT 0,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_asesi_potential_methods PRIMARY KEY (asesi_potential_id, assessment_method_id),
    CONSTRAINT fk_asesi_potential_methods_potential FOREIGN KEY (asesi_potential_id)
        REFERENCES asesi_potentials (id) ON DELETE CASCADE,
    CONSTRAINT fk_asesi_potential_methods_method FOREIGN KEY (assessment_method_id)
        REFERENCES assessment_methods (id) ON DELETE CASCADE
);
