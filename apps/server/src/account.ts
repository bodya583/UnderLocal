import password from '@inquirer/password';
import { hash, argon2id } from 'argon2';
import { atomic, pool, mode } from './db.ts';
import { normalize } from '@underlocal/contracts/fynway';
const role =
  process.argv[2] === '--guest'
    ? 'guest'
    : process.argv[2] === '--owner'
      ? 'owner'
      : 'team';
const args = process.argv.slice(role !== 'team' ? 3 : 2);
const [action, raw] = args;
if (
  !process.stdin.isTTY ||
  args.length !== 2 ||
  (role !== 'team' && mode !== 'demo') ||
  !['create', 'disable', 'reset'].includes(action) ||
  !raw?.trim() ||
  raw.length > 140
)
  throw Error('Use an interactive terminal and create|reset|disable LOGIN');
const login = normalize(raw);
try {
  let digest: string | null = null;
  if (action !== 'disable') {
    const value = await password({
      message: 'Новий пароль, 15–1024 символи',
      mask: true,
    });
    if (
      value.length < 15 ||
      value.length > 1024 ||
      value !== (await password({ message: 'Повторіть пароль', mask: true }))
    )
      throw Error();
    digest = await hash(value, { type: argon2id });
  }
  await atomic(async (db) => {
    if (action !== 'create')
      await db.query(
        `SELECT pg_advisory_xact_lock(hashtext(id::text)) FROM ${role}_user WHERE login=$1`,
        [login],
      );
    const user =
      action === 'create'
        ? await db.query(
            `INSERT INTO ${role}_user(login,hash) VALUES($1,$2) RETURNING id`,
            [login, digest],
          )
        : await db.query(
            `UPDATE ${role}_user SET hash=coalesce($2,hash),active=$3 WHERE login=$1 RETURNING id`,
            [login, digest, action === 'reset'],
          );
    if (!user.rowCount) throw Error();
    if (role === 'owner' && action === 'disable') {
      const id = user.rows[0].id;
      await db.query(
        "UPDATE owner_claim SET state='withdrawn',closed=now() WHERE applicant=$1 AND state='pending'",
        [id],
      );
      await db.query(
        "UPDATE membership SET revoked=now(),reason='ACCOUNT_DISABLED' WHERE applicant=$1 AND revoked IS NULL",
        [id],
      );
      await db.query(
        "UPDATE proposal SET state='withdrawn',closed=now() WHERE grant_id IN (SELECT id FROM membership WHERE applicant=$1) AND state='pending'",
        [id],
      );
    }
    await db.query(`DELETE FROM ${role}_session WHERE member=$1`, [
      user.rows[0].id,
    ]);
  });
  console.log('Зміни збережено');
} catch {
  console.error('Зміни відхилено. Перевірте дію, логін і введення.');
  process.exitCode = 1;
} finally {
  await pool.end();
}
