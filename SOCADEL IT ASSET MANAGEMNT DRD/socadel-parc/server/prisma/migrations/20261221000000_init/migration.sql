-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'TECHNICIAN');
CREATE TYPE "AssetStatus" AS ENUM ('IN_STOCK', 'ASSIGNED', 'PENDING_DECOMMISSION', 'DECOMMISSIONED');
CREATE TYPE "AssignmentMode" AS ENUM ('INDIVIDUAL', 'UNIT', 'PROJECT');
CREATE TYPE "MovementType" AS ENUM ('ENTRY', 'ASSIGNMENT', 'RETURN', 'DECOMMISSION_OPENED', 'DECOMMISSIONED');
CREATE TYPE "DocumentType" AS ENUM ('ASSIGNMENT', 'DECOMMISSION');

-- CreateTable
CREATE TABLE "account" (
    "id" SERIAL NOT NULL,
    "username" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "must_change_password" BOOLEAN NOT NULL DEFAULT true,
    "credentials_version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "account_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "person" (
    "id" SERIAL NOT NULL,
    "domain_name" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "job_title" TEXT NOT NULL DEFAULT '',
    "department" TEXT NOT NULL DEFAULT '',
    "location" TEXT NOT NULL DEFAULT '',
    "search_text" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "person_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "product_model" (
    "id" SERIAL NOT NULL,
    "brand" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "device_name" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "product_model_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "asset" (
    "id" SERIAL NOT NULL,
    "product_model_id" INTEGER NOT NULL,
    "serial_number" TEXT NOT NULL,
    "machine_name" TEXT NOT NULL DEFAULT '',
    "status" "AssetStatus" NOT NULL DEFAULT 'IN_STOCK',
    "entered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "photo_path" TEXT,
    CONSTRAINT "asset_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "stock_item" (
    "id" SERIAL NOT NULL,
    "designation" TEXT NOT NULL,
    "quantity_received" INTEGER NOT NULL DEFAULT 0,
    "quantity_available" INTEGER NOT NULL DEFAULT 0,
    "quantity_decommissioned" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "stock_item_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "assignment" (
    "id" SERIAL NOT NULL,
    "asset_id" INTEGER,
    "stock_item_id" INTEGER,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "person_id" INTEGER NOT NULL,
    "mode" "AssignmentMode" NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMP(3),
    "replaced_asset_id" INTEGER,
    CONSTRAINT "assignment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "decommission" (
    "id" SERIAL NOT NULL,
    "asset_id" INTEGER NOT NULL,
    "fields" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "signed_at" TIMESTAMP(3),
    CONSTRAINT "decommission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "document" (
    "id" SERIAL NOT NULL,
    "type" "DocumentType" NOT NULL,
    "reference" TEXT NOT NULL,
    "pdf_path" TEXT NOT NULL,
    "signed_scan_path" TEXT,
    "assignment_id" INTEGER,
    "decommission_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "document_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "movement" (
    "id" SERIAL NOT NULL,
    "type" "MovementType" NOT NULL,
    "asset_id" INTEGER,
    "stock_item_id" INTEGER,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "person_id" INTEGER,
    "account_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "movement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "session" (
    "sid" VARCHAR NOT NULL,
    "sess" JSON NOT NULL,
    "expire" TIMESTAMP(6) NOT NULL,
    CONSTRAINT "session_pkey" PRIMARY KEY ("sid")
);

-- CreateIndex
CREATE UNIQUE INDEX "account_username_key" ON "account"("username");
CREATE UNIQUE INDEX "person_domain_name_key" ON "person"("domain_name");
CREATE UNIQUE INDEX "product_model_brand_reference_key" ON "product_model"("brand", "reference");
CREATE UNIQUE INDEX "asset_serial_number_key" ON "asset"("serial_number");
CREATE UNIQUE INDEX "stock_item_designation_key" ON "stock_item"("designation");
CREATE UNIQUE INDEX "document_reference_key" ON "document"("reference");
CREATE INDEX "IDX_session_expire" ON "session"("expire");

-- AddForeignKey
ALTER TABLE "asset" ADD CONSTRAINT "asset_product_model_id_fkey" FOREIGN KEY ("product_model_id") REFERENCES "product_model"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "assignment" ADD CONSTRAINT "assignment_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "assignment" ADD CONSTRAINT "assignment_stock_item_id_fkey" FOREIGN KEY ("stock_item_id") REFERENCES "stock_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "assignment" ADD CONSTRAINT "assignment_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "assignment" ADD CONSTRAINT "assignment_replaced_asset_id_fkey" FOREIGN KEY ("replaced_asset_id") REFERENCES "asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "decommission" ADD CONSTRAINT "decommission_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "document" ADD CONSTRAINT "document_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "document" ADD CONSTRAINT "document_decommission_id_fkey" FOREIGN KEY ("decommission_id") REFERENCES "decommission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "movement" ADD CONSTRAINT "movement_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "movement" ADD CONSTRAINT "movement_stock_item_id_fkey" FOREIGN KEY ("stock_item_id") REFERENCES "stock_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "movement" ADD CONSTRAINT "movement_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "movement" ADD CONSTRAINT "movement_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ===== Règles de gestion garanties par la base =====

-- Numéro de série normalisé (majuscules, sans espaces), donc unique pour de vrai.
ALTER TABLE "asset" ADD CONSTRAINT "asset_serial_normalized"
  CHECK ("serial_number" <> '' AND "serial_number" = upper(regexp_replace("serial_number", '\s', '', 'g')));

-- Un article n'a qu'un détenteur à la fois.
CREATE UNIQUE INDEX "assignment_one_holder" ON "assignment"("asset_id") WHERE "ended_at" IS NULL;

-- Une attribution porte sur un article sérialisé OU sur une quantité.
ALTER TABLE "assignment" ADD CONSTRAINT "assignment_target"
  CHECK (num_nonnulls("asset_id", "stock_item_id") = 1 AND "quantity" >= 1
         AND ("asset_id" IS NULL OR "quantity" = 1));

-- Les quantités ne deviennent jamais négatives.
ALTER TABLE "stock_item" ADD CONSTRAINT "stock_item_quantities"
  CHECK ("quantity_available" >= 0 AND "quantity_decommissioned" >= 0
         AND "quantity_received" >= "quantity_available" + "quantity_decommissioned");

-- Aucun historique n'est supprimé : table movement en ajout seul.
CREATE FUNCTION "movement_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'La table movement n''accepte que des ajouts';
END;
$$;
CREATE TRIGGER "movement_no_change" BEFORE UPDATE OR DELETE ON "movement"
  FOR EACH ROW EXECUTE FUNCTION "movement_append_only"();
CREATE TRIGGER "movement_no_truncate" BEFORE TRUNCATE ON "movement"
  FOR EACH STATEMENT EXECUTE FUNCTION "movement_append_only"();
