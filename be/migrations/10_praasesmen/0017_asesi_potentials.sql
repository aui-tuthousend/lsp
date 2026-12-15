-- MASTER: Potensi Asesi. Dikelola Admin; sama untuk semua pengajuan.
-- Keterkaitannya dengan metode asesmen ada di tabel asesi_potential_methods.
CREATE TABLE IF NOT EXISTS asesi_potentials (
    id         varchar(32) PRIMARY KEY,
    code       varchar(50) NOT NULL,     -- mis. 'pelatihan_telusur'
    label      text        NOT NULL,
    sort_order smallint    NOT NULL DEFAULT 0,
    is_active  boolean     NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_asesi_potentials_code UNIQUE (code)
);
