import { Bind, Controller, Dependencies, Get, Query } from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { DivisasService } from './divisas.service';

@ApiTags('divisas')
@Controller('divisas')
@Dependencies(DivisasService)
export class DivisasController {
  constructor(divisas) {
    this.divisas = divisas;
  }

  /** Ejemplo: GET /api/divisas/convertir?monto=250&de=MXN&a=USD */
  @Get('convertir')
  @ApiQuery({ name: 'monto', type: Number, example: 250 })
  @ApiQuery({ name: 'de', required: false, example: 'MXN' })
  @ApiQuery({ name: 'a', required: false, example: 'USD' })
  @Bind(Query('monto'), Query('de'), Query('a'))
  convertir(monto, de, a) {
    return this.divisas.convertir(monto, de ?? 'MXN', a ?? 'USD');
  }
}
