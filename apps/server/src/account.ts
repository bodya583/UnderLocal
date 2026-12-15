import password from '@inquirer/password';
import { hash, argon2id } from 'argon2';
import { atomic, pool } from './db.ts';
import { normalize } from '@underlocal/contracts/fynway';
const [action, raw] = process.argv.slice(2);
if (
  !process.stdin.isTTY ||
  process.argv.length !== 4 ||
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
        'SELECT pg_advisory_xact_lock(hashtext(id::text)) FROM team_user WHERE login=$1',
        [login],
      );
    const user =
      action === 'create'
        ? await db.query(
            'INSERT INTO team_user(login,hash) VALUES($1,$2) RETURNING id',
            [login, digest],
          )
        : await db.query(
            'UPDATE team_user SET hash=coalesce($2,hash),active=$3 WHERE login=$1 RETURNING id',
            [login, digest, action === 'reset'],
          );
    if (!user.rowCount) throw Error();
    await db.query('DELETE FROM team_session WHERE member=$1', [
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
