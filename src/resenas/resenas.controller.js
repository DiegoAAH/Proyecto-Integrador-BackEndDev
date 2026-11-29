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
import { ActualizarResenaDto } from './dto/actualizar-resena.dto';
import { CrearResenaDto } from './dto/crear-resena.dto';
import { ResenasService } from './resenas.service';

@ApiTags('reseñas')
@Controller()
@Dependencies(ResenasService)
export class ResenasController {
  constructor(resenas) {
    this.resenas = resenas;
  }

  @Get('tiendas/:id/resenas')
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @Bind(Param('id', ParseUUIDPipe))
  deTienda(id) {
    return this.resenas.deTienda(id);
  }

  @Post('resenas')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.CLIENTE)
  @ApiBody({ type: CrearResenaDto })
  @Bind(Body(validar(CrearResenaDto)), UsuarioActual())
  crear(dto, usuario) {
    return this.resenas.crear(dto, usuario);
  }

  @Get('resenas/mias')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.CLIENTE)
  @Bind(UsuarioActual())
  mias(usuario) {
    return this.resenas.misResenas(usuario);
  }

  @Get('resenas/:id')
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @Bind(Param('id', ParseUUIDPipe))
  detalle(id) {
    return this.resenas.buscar(id);
  }

  @Patch('resenas/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.CLIENTE)
  @ApiBody({ type: ActualizarResenaDto })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @Bind(Param('id', ParseUUIDPipe), Body(validar(ActualizarResenaDto)), UsuarioActual())
  actualizar(id, dto, usuario) {
    return this.resenas.actualizar(id, dto, usuario);
  }

  @Delete('resenas/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.CLIENTE, Rol.ADMIN)
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @Bind(Param('id', ParseUUIDPipe), UsuarioActual())
  eliminar(id, usuario) {
    return this.resenas.eliminar(id, usuario);
  }
}
