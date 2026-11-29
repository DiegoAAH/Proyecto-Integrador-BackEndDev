import {
  Bind,
  Body,
  Controller,
  Dependencies,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { UsuarioActual } from '../common/decorators/usuario-actual.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { validar } from '../common/pipes/validar';
import { Rol } from '../usuarios/rol.enum';
import { AsignarRepartidorDto } from './dto/asignar-repartidor.dto';
import { CambiarEstadoDto } from './dto/cambiar-estado.dto';
import { CrearIncidenciaDto } from './dto/crear-incidencia.dto';
import { CrearPedidoDto } from './dto/crear-pedido.dto';
import { FiltroPedidosDto } from './dto/filtro-pedidos.dto';
import { IncidenciasService } from './incidencias.service';
import { PedidosService } from './pedidos.service';

@ApiTags('pedidos')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('pedidos')
@Dependencies(PedidosService, IncidenciasService)
export class PedidosController {
  constructor(pedidos, incidencias) {
    this.pedidos = pedidos;
    this.incidencias = incidencias;
  }

  @Post()
  @Roles(Rol.CLIENTE)
  @ApiBody({ type: CrearPedidoDto })
  @Bind(Body(validar(CrearPedidoDto)), UsuarioActual())
  crear(dto, usuario) {
    return this.pedidos.crear(dto, usuario);
  }

  @Get()
  @ApiQuery({ name: 'estado', required: false })
  @ApiQuery({ name: 'activos', required: false, enum: ['true', 'false'] })
  @Bind(Query(validar(FiltroPedidosDto)), UsuarioActual())
  listar(filtro, usuario) {
    return this.pedidos.listar(filtro, usuario);
  }

  @Get(':id')
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @Bind(Param('id', ParseUUIDPipe), UsuarioActual())
  detalle(id, usuario) {
    return this.pedidos.detalle(id, usuario);
  }

  @Get(':id/eventos')
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @Bind(Param('id', ParseUUIDPipe), UsuarioActual())
  eventos(id, usuario) {
    return this.pedidos.historial(id, usuario);
  }

  /** Total convertido con el tipo de cambio del día (API externa Frankfurter). */
  @Get(':id/total')
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiQuery({ name: 'moneda', required: false, example: 'USD' })
  @Bind(Param('id', ParseUUIDPipe), Query('moneda'), UsuarioActual())
  total(id, moneda, usuario) {
    return this.pedidos.totalEnMoneda(id, moneda ?? 'USD', usuario);
  }

  @Patch(':id/estado')
  @ApiBody({ type: CambiarEstadoDto })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @Bind(Param('id', ParseUUIDPipe), Body(validar(CambiarEstadoDto)), UsuarioActual())
  cambiarEstado(id, dto, usuario) {
    return this.pedidos.cambiarEstado(id, dto, usuario);
  }

  @Patch(':id/repartidor')
  @Roles(Rol.VENDEDOR, Rol.ADMIN)
  @ApiBody({ type: AsignarRepartidorDto })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @Bind(Param('id', ParseUUIDPipe), Body(validar(AsignarRepartidorDto)), UsuarioActual())
  asignarRepartidor(id, dto, usuario) {
    return this.pedidos.asignarRepartidor(id, dto, usuario);
  }

  @Post(':id/incidencias')
  @Roles(Rol.REPARTIDOR, Rol.ADMIN)
  @ApiBody({ type: CrearIncidenciaDto })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @Bind(Param('id', ParseUUIDPipe), Body(validar(CrearIncidenciaDto)), UsuarioActual())
  reportarIncidencia(id, dto, usuario) {
    return this.incidencias.crear(id, dto, usuario);
  }

  @Get(':id/incidencias')
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @Bind(Param('id', ParseUUIDPipe), UsuarioActual())
  incidenciasDelPedido(id, usuario) {
    return this.incidencias.listarDePedido(id, usuario);
  }
}
