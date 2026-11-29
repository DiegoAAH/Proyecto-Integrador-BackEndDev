import {
  Bind,
  Body,
  Controller,
  Delete,
  Dependencies,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiParam, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { UsuarioActual } from '../common/decorators/usuario-actual.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { validar } from '../common/pipes/validar';
import { Rol } from '../usuarios/rol.enum';
import { DireccionesService } from './direcciones.service';
import { ActualizarDireccionDto } from './dto/actualizar-direccion.dto';
import { CrearDireccionDto } from './dto/crear-direccion.dto';

@ApiTags('direcciones')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.CLIENTE)
@Controller('direcciones')
@Dependencies(DireccionesService)
export class DireccionesController {
  constructor(direcciones) {
    this.direcciones = direcciones;
  }

  @Get()
  @Bind(UsuarioActual())
  listar(usuario) {
    return this.direcciones.listar(usuario.id);
  }

  @Post()
  @ApiBody({ type: CrearDireccionDto })
  @Bind(Body(validar(CrearDireccionDto)), UsuarioActual())
  crear(dto, usuario) {
    return this.direcciones.crear(dto, usuario.id);
  }

  @Get(':id')
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @Bind(Param('id', ParseUUIDPipe), UsuarioActual())
  detalle(id, usuario) {
    return this.direcciones.buscarPropia(id, usuario.id);
  }

  @Patch(':id')
  @ApiBody({ type: ActualizarDireccionDto })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @Bind(Param('id', ParseUUIDPipe), Body(validar(ActualizarDireccionDto)), UsuarioActual())
  actualizar(id, dto, usuario) {
    return this.direcciones.actualizar(id, dto, usuario.id);
  }

  @Delete(':id')
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @Bind(Param('id', ParseUUIDPipe), UsuarioActual())
  eliminar(id, usuario) {
    return this.direcciones.eliminar(id, usuario.id);
  }
}
