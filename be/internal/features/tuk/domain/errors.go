package domain

import "errors"

var (
	ErrNotFound = errors.New("tuk not found")
	ErrConflict = errors.New("tuk already exists")

	ErrTukTypeNotFound = errors.New("tuk type not found")
	ErrTukTypeConflict = errors.New("tuk type already exists")
	ErrTukTypeInUse    = errors.New("tuk type is in use")
)
