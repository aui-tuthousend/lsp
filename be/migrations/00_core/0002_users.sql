CREATE TABLE IF NOT EXISTS users (
    id                varchar(32)  PRIMARY KEY,                 -- short uuid, digenerate di Go
    role_id           varchar(32)  NOT NULL,
    isvalid           boolean      not null default true,
    name              varchar(255) NOT NULL,
    email             citext       NOT NULL,
    phone             varchar(20),
    nomor_registrasi  varchar(50),
    password_hash     text         NOT NULL,
    email_verified_at timestamptz,
    remember_token    varchar(100),
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    deleted_at        timestamptz,
    CONSTRAINT fk_users_role             FOREIGN KEY (role_id) REFERENCES roles (id),
    CONSTRAINT uq_users_email            UNIQUE (email),
    CONSTRAINT uq_users_nomor_registrasi UNIQUE (nomor_registrasi)
);

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_users_role_created_at_not_deleted ON users (role_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_users_created_at_not_deleted ON users (created_at DESC) WHERE deleted_at IS NULL;
