CREATE TABLE child_menus (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    child_id       BIGINT      NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    source_menu_id BIGINT      REFERENCES menus(id) ON DELETE SET NULL,
    name           TEXT        NOT NULL,
    age_group      TEXT        NOT NULL CHECK (age_group IN ('6-8_bulan', '9-11_bulan', '12-23_bulan', '24-59_bulan')),
    serving_info   TEXT,
    status         TEXT        NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'nonaktif')),
    created_by     BIGINT      REFERENCES users(id),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX child_menus_child_idx ON child_menus (child_id, status, age_group);

CREATE TABLE child_menu_ingredients (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    child_menu_id BIGINT        NOT NULL REFERENCES child_menus(id) ON DELETE CASCADE,
    food_item_id  BIGINT        NOT NULL REFERENCES food_items(id),
    quantity      NUMERIC(10,2) NOT NULL CHECK (quantity > 0),
    unit          TEXT          NOT NULL
);
CREATE INDEX child_menu_ingredients_menu_idx ON child_menu_ingredients (child_menu_id);

CREATE TABLE child_menu_exclusions (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    child_id   BIGINT      NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    menu_id    BIGINT      NOT NULL REFERENCES menus(id) ON DELETE CASCADE,
    created_by BIGINT      REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (child_id, menu_id)
);
CREATE INDEX child_menu_exclusions_child_idx ON child_menu_exclusions (child_id);
