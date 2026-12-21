ALTER TABLE place_review ADD COLUMN photo text CHECK(length(photo)<=300000),
 ADD COLUMN reply text CHECK(char_length(reply) BETWEEN 5 AND 600),
 ADD COLUMN replied_by uuid REFERENCES membership ON DELETE SET NULL;