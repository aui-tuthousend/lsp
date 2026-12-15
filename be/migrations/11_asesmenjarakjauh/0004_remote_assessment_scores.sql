-- Skor teknik per movement: indikator rubrik dinilai satu per satu oleh asesor.
--
-- Kenapa per indikator, bukan satu angka: rubrik sudah mendefinisikan indikator
-- berbobot. Menyimpan satu angka saja membuat bobot itu tidak bermakna dan
-- menghilangkan jejak mengapa skornya begitu.
--
-- `technical_score` (kolom lama) tetap diisi sebagai hasil akhir berbobot
-- indikator, supaya query agregat tidak perlu menghitung ulang JSONB.
ALTER TABLE remote_assessment_movements
    ADD COLUMN IF NOT EXISTS indicator_scores jsonb,
    ADD COLUMN IF NOT EXISTS scored_by        varchar(32),
    ADD COLUMN IF NOT EXISTS scored_at        timestamptz;

ALTER TABLE remote_assessment_movements
    DROP CONSTRAINT IF EXISTS fk_remote_movements_scorer;

ALTER TABLE remote_assessment_movements
    ADD CONSTRAINT fk_remote_movements_scorer FOREIGN KEY (scored_by)
        REFERENCES users (id) ON DELETE SET NULL;

-- Skor hanya boleh ada pada baris VERIFIED (aturan yang sudah berlaku untuk
-- technical_score); pastikan kolom pendampingnya ikut terisi.
ALTER TABLE remote_assessment_movements
    DROP CONSTRAINT IF EXISTS ck_remote_movements_scored;

ALTER TABLE remote_assessment_movements
    ADD CONSTRAINT ck_remote_movements_scored CHECK (
        technical_score IS NULL
        OR (scored_by IS NOT NULL AND scored_at IS NOT NULL
            AND boundary_source = 'VERIFIED'::boundary_source)
    );

CREATE INDEX IF NOT EXISTS idx_remote_movements_scorer
    ON remote_assessment_movements (scored_by);
