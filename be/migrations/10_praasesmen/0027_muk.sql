-- Master MUK (Materi Uji Kompetensi) — versi materi uji kompetensi.
-- Dikelola Admin; hanya memiliki kode & status aktif (tanpa urutan tampil).
-- Disambungkan ke master metode asesmen (assessment_methods.muk_id) agar admin
-- dapat memfilter metode per MUK. Data seed MUK ada di `be/seeders` (cmd/seed).
CREATE TABLE IF NOT EXISTS muk (
    id         varchar(32) PRIMARY KEY,
    code       varchar(50) NOT NULL,
    is_active  boolean     NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_muk_code UNIQUE (code)
);

-- Setiap metode asesmen boleh terhubung ke satu MUK (opsional). ON DELETE SET NULL
-- agar penghapusan MUK tidak memutus metode yang memakainya.
ALTER TABLE assessment_methods
    ADD COLUMN IF NOT EXISTS muk_id varchar(32);

ALTER TABLE assessment_methods
    DROP CONSTRAINT IF EXISTS fk_assessment_methods_muk;
ALTER TABLE assessment_methods
    ADD CONSTRAINT fk_assessment_methods_muk FOREIGN KEY (muk_id)
        REFERENCES muk (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_assessment_methods_muk_id
    ON assessment_methods (muk_id);

-- Hanya satu MUK yang boleh aktif: MUK aktif adalah versi yang dipakai metode
-- asesmen pada pra-asesmen. Guard di level DB lewat unique index parsial —
-- mengaktifkan MUK kedua gagal (23505) sampai MUK aktif lain dinonaktifkan.
CREATE UNIQUE INDEX IF NOT EXISTS uq_muk_single_active
    ON muk (is_active) WHERE is_active;
