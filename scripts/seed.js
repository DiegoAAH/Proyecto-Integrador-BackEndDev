/**
 * Datos de demostración: npm run seed
 * Crea (si no existen) un vendedor, un repartidor y un cliente, una tienda con productos,
 * una dirección del cliente y un pedido en preparación con repartidor asignado.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { CatalogoService } from '../src/catalogo/catalogo.service';
import { DireccionesService } from '../src/direcciones/direcciones.service';
import { PedidosService } from '../src/pedidos/pedidos.service';
import { Rol } from '../src/usuarios/rol.enum';
import { UsuariosService } from '../src/usuarios/usuarios.service';

const PASSWORD = 'Demo12345';
const CUENTAS = [
  { nombre: 'Valeria Vendedora', email: 'vendedor@trackorder.local', rol: Rol.VENDEDOR },
  { nombre: 'Ramón Repartidor', email: 'repartidor@trackorder.local', rol: Rol.REPARTIDOR },
  { nombre: 'Carla Cliente', email: 'cliente@trackorder.local', rol: Rol.CLIENTE },
];

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const usuarios = app.get(UsuariosService);
  const catalogo = app.get(CatalogoService);
  const direcciones = app.get(DireccionesService);
  const pedidos = app.get(PedidosService);

  const existentes = await usuarios.buscarParaLogin(CUENTAS[0].email);
  if (existentes) {
    console.log('Los datos de demostración ya existen.');
    await app.close();
    return;
  }

  const creados = [];
  for (const cuenta of CUENTAS) creados.push(await usuarios.crear({ ...cuenta, password: PASSWORD }));
  const [v, r, c] = creados.map((u) => ({ id: u.id, rol: u.rol }));

  const tienda = await catalogo.crearTienda({ nombre: 'Panadería La Espiga', descripcion: 'Pan artesanal y café' }, v);
  const productos = [];
  for (const [nombre, precio] of [
    ['Concha de vainilla', 18.5],
    ['Cuernito', 16],
    ['Café americano', 32],
    ['Pastel de tres leches (rebanada)', 55],
  ]) {
    productos.push(await catalogo.crearProducto(tienda.id, { nombre, precio }, v));
  }

  const casa = await direcciones.crear(
    { alias: 'Casa', calle: 'Av. Vallarta 1234', colonia: 'Arcos Vallarta', ciudad: 'Guadalajara', codigoPostal: '44130' },
    c.id,
  );
  const pedido = await pedidos.crear(
    {
      tiendaId: tienda.id,
      items: [
        { productoId: productos[0].id, cantidad: 4 },
        { productoId: productos[2].id, cantidad: 2 },
      ],
      direccionId: casa.id,
    },
    c,
  );
  await pedidos.cambiarEstado(pedido.id, { estado: 'confirmado' }, v);
  await pedidos.asignarRepartidor(pedido.id, { repartidorId: r.id }, v);
  await pedidos.cambiarEstado(pedido.id, { estado: 'en_preparacion' }, v);

  console.log('Datos de demostración creados. Contraseña de las cuentas:', PASSWORD);
  CUENTAS.forEach((cuenta) => console.log(`  ${cuenta.rol.padEnd(10)} ${cuenta.email}`));
  console.log(`  Tienda ${tienda.id} · Pedido ${pedido.id} (en_preparacion)`);
  await app.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
