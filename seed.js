// Crea o restablece las cuentas de demostración de BLINDOVA.
const db = require('./db');
const bcrypt = require('bcryptjs');
const hash = bcrypt.hashSync('1234', 10);
db.prepare('UPDATE users SET activo=0').run();
const cuentas = [
  ['Usuario 1', 'usuario1', 'estudiante'],
  ['Usuario 2', 'usuario2', 'estudiante'],
  ['Usuario 3', 'usuario3', 'estudiante'],
  ['Docente', 'docente', 'profesor']
];
const existe = db.prepare('SELECT id FROM users WHERE usuario=?');
const insertar = db.prepare(`INSERT INTO users (nombre,usuario,password_hash,requiere_configuracion,rol,activo)
  VALUES (?,?,?,0,?,1)`);
const actualizar = db.prepare(`UPDATE users SET nombre=?,password_hash=?,requiere_configuracion=0,rol=?,activo=1
  WHERE usuario=?`);
for (const [nombre, usuario, rol] of cuentas) {
  if (existe.get(usuario)) actualizar.run(nombre, hash, rol, usuario);
  else insertar.run(nombre, usuario, hash, rol);
}
console.log('Cuentas de BLINDOVA listas. Contraseña temporal de todas: 1234.');
cuentas.forEach(([nombre, usuario, rol]) => console.log(`${usuario} / 1234 — ${rol}`));
