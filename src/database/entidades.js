import { Producto } from '../catalogo/producto.entity';
import { Tienda } from '../catalogo/tienda.entity';
import { Direccion } from '../direcciones/direccion.entity';
import { DetallePedido, EventoPedido, Incidencia, Pedido } from '../pedidos/pedido.entity';
import { Resena } from '../resenas/resena.entity';
import { Usuario } from '../usuarios/usuario.entity';

/** Las 9 entidades del sistema. Las usan las migraciones y los scripts fuera de Nest. */
export const ENTIDADES = [Usuario, Tienda, Producto, Direccion, Pedido, DetallePedido, EventoPedido, Incidencia, Resena];
