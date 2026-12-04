-- MASTER: Potensi Asesi & keterkaitannya dengan Instrumen Asesmen (IA.01..IA.11).
-- Master instruments_assessment didefinisikan di 0012 (dipakai MAPA.01/MAPA.02).
-- Dikelola Admin; sama untuk semua pengajuan.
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
