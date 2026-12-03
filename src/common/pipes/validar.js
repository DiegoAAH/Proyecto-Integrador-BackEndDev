import { BadRequestException, ValidationPipe } from '@nestjs/common';

/**
 * Mensajes en español para las reglas de class-validator que se usan en los DTO.
 * Solo reemplazan el mensaje por defecto (en inglés); si el DTO define su propio
 * mensaje, ese se respeta.
 */
const MENSAJES = {
  isUuid: (c) => `${c} debe ser un UUID válido`,
  isString: (c) => `${c} debe ser texto`,
  isNotEmpty: (c) => `${c} es obligatorio`,
  isEmail: (c) => `${c} debe ser un email válido`,
  isInt: (c) => `${c} debe ser un número entero`,
  isNumber: (c) => `${c} debe ser un número`,
  isPositive: (c) => `${c} debe ser mayor que 0`,
  isBoolean: (c) => `${c} debe ser verdadero o falso`,
  isArray: (c) => `${c} debe ser una lista`,
  isEnum: (c, v) => `${c} debe ser uno de: ${v.join(', ')}`,
  isIn: (c, v) => `${c} debe ser uno de: ${v.join(', ')}`,
  min: (c, v) => `${c} debe ser al menos ${v[0]}`,
  max: (c, v) => `${c} debe ser como máximo ${v[0]}`,
  minLength: (c, v) => `${c} debe tener al menos ${v[0]} caracteres`,
  maxLength: (c, v) => `${c} debe tener como máximo ${v[0]} caracteres`,
  arrayMinSize: (c, v) => `${c} debe tener al menos ${v[0]} elemento(s)`,
  arrayMaxSize: (c, v) => `${c} debe tener como máximo ${v[0]} elementos`,
  isUrl: (c) => `${c} debe ser una URL válida`,
  whitelistValidation: (c) => `El campo ${c} no está permitido`,
};

/** El mensaje por defecto de class-validator está en inglés ("x must be...", "x should not..."). */
const esMensajePorDefecto = (mensaje) => /\b(must|should)\b|has failed the validation/.test(mensaje);

/** Convierte los errores de class-validator (incluidos los anidados, como items[0].cantidad) en mensajes. */
export function mensajesDeValidacion(errores, prefijo = '') {
  return errores.flatMap((error) => {
    const campo = prefijo ? `${prefijo}.${error.property}` : error.property;
    const propios = Object.entries(error.constraints ?? {}).map(([regla, mensaje]) => {
      const traducir = MENSAJES[regla];
      if (!traducir || !esMensajePorDefecto(mensaje)) return mensaje;
      return traducir(campo, extraerValores(regla, mensaje));
    });
    return [...propios, ...mensajesDeValidacion(error.children ?? [], campo)];
  });
}

/** Recupera el límite o las opciones que class-validator pone en su mensaje por defecto. */
function extraerValores(regla, mensaje) {
  if (regla === 'isEnum' || regla === 'isIn') {
    const lista = mensaje.split(':').pop();
    return lista.split(',').map((v) => v.trim()).filter(Boolean);
  }
  const numero = mensaje.match(/-?\d+(\.\d+)?/);
  return numero ? [numero[0]] : [];
}

/**
 * Valida y transforma un body o query con las reglas del DTO indicado.
 * Uso en un controlador: @Bind(Body(validar(CrearTiendaDto))).
 *
 * En TypeScript Nest deduce el DTO a partir del tipo del parámetro; en JavaScript
 * no existe esa información, así que se le indica explícitamente con expectedType.
 */
export function validar(Dto) {
  return new ValidationPipe({
    expectedType: Dto,
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errores) => new BadRequestException(mensajesDeValidacion(errores)),
  });
}
