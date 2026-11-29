import {
  Bind,
  Body,
  Controller,
  Delete,
  Dependencies,
  Get,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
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
import { ActualizarIncidenciaDto } from './dto/actualizar-incidencia.dto';
import { EstadoIncidencia } from './estado-pedido.enum';
import { IncidenciasService } from './incidencias.service';

@ApiTags('incidencias')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.ADMIN, Rol.VENDEDOR, Rol.REPARTIDOR)
@Controller('incidencias')
@Dependencies(IncidenciasService)
export class IncidenciasController {
  constructor(incidencias) {
    this.incidencias = incidencias;
  }

  @Get()
  @ApiQuery({ name: 'estado', enum: EstadoIncidencia, required: false })
  @Bind(Query('estado', new ParseEnumPipe(EstadoIncidencia, { optional: true })), UsuarioActual())
  listar(estado, usuario) {
    return this.incidencias.listar(estado, usuario);
  }

  @Get(':id')
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @Bind(Param('id', ParseUUIDPipe), UsuarioActual())
  async detalle(id, usuario) {
    const { incidencia } = await this.incidencias.buscar(id, usuario);
    return incidencia;
  }

  @Patch(':id')
  @ApiBody({ type: ActualizarIncidenciaDto })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @Bind(Param('id', ParseUUIDPipe), Body(validar(ActualizarIncidenciaDto)), UsuarioActual())
  actualizar(id, dto, usuario) {
    return this.incidencias.actualizar(id, dto, usuario);
  }

  @Delete(':id')
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @Bind(Param('id', ParseUUIDPipe), UsuarioActual())
  eliminar(id, usuario) {
    return this.incidencias.eliminar(id, usuario);
  }
}
