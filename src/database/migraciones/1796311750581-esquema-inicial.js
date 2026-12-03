/**
 * Esquema inicial: las 9 tablas, sus enums y llaves foráneas.
 * Generada con npm run db:generar -- esquema-inicial y ajustada a mano: el enum estado_pedido
 * lo comparten pedido y evento_pedido, así que se crea y se borra una sola vez.
 */
export class EsquemaInicial1796311750581 {
  name = 'EsquemaInicial1796311750581';

  async up(queryRunner) {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.query("CREATE TYPE \"public\".\"usuario_rol_enum\" AS ENUM('cliente', 'vendedor', 'repartidor', 'admin')");
    await queryRunner.query("CREATE TABLE \"usuario\" (\"id\" uuid NOT NULL DEFAULT uuid_generate_v4(), \"nombre\" character varying NOT NULL, \"email\" character varying NOT NULL, \"password_hash\" character varying, \"google_id\" character varying, \"avatar_url\" character varying, \"rol\" \"public\".\"usuario_rol_enum\" NOT NULL DEFAULT 'cliente', \"activo\" boolean NOT NULL DEFAULT true, \"creado_en\" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT \"UQ_2863682842e688ca198eb25c124\" UNIQUE (\"email\"), CONSTRAINT \"UQ_3d66f5587e892b8f3ef6f4a2077\" UNIQUE (\"google_id\"), CONSTRAINT \"PK_a56c58e5cabaa04fb2c98d2d7e2\" PRIMARY KEY (\"id\"))");
    await queryRunner.query("CREATE TABLE \"tienda\" (\"id\" uuid NOT NULL DEFAULT uuid_generate_v4(), \"nombre\" character varying NOT NULL, \"descripcion\" text, \"propietario_id\" uuid NOT NULL, \"activa\" boolean NOT NULL DEFAULT true, \"creado_en\" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT \"PK_5361d79e3c876f4a48cd8032e68\" PRIMARY KEY (\"id\"))");
    await queryRunner.query("CREATE TABLE \"producto\" (\"id\" uuid NOT NULL DEFAULT uuid_generate_v4(), \"tienda_id\" uuid NOT NULL, \"nombre\" character varying NOT NULL, \"descripcion\" text, \"precio\" numeric(10,2) NOT NULL, \"imagen_url\" character varying, \"disponible\" boolean NOT NULL DEFAULT true, \"creado_en\" TIMESTAMP NOT NULL DEFAULT now(), \"actualizado_en\" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT \"PK_5be023b11909fe103e24c740c7d\" PRIMARY KEY (\"id\"))");
    await queryRunner.query("CREATE TABLE \"direccion\" (\"id\" uuid NOT NULL DEFAULT uuid_generate_v4(), \"usuario_id\" uuid NOT NULL, \"alias\" character varying NOT NULL, \"calle\" character varying NOT NULL, \"colonia\" character varying, \"ciudad\" character varying NOT NULL, \"codigo_postal\" character varying(5) NOT NULL, \"referencias\" text, \"principal\" boolean NOT NULL DEFAULT false, \"creado_en\" TIMESTAMP NOT NULL DEFAULT now(), \"actualizado_en\" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT \"PK_fd40f79091ad0e37bac52fe5c5b\" PRIMARY KEY (\"id\"))");
    await queryRunner.query("CREATE TYPE \"public\".\"estado_pedido\" AS ENUM('creado', 'confirmado', 'en_preparacion', 'listo', 'en_camino', 'entregado', 'cancelado')");
    await queryRunner.query("CREATE TABLE \"pedido\" (\"id\" uuid NOT NULL DEFAULT uuid_generate_v4(), \"cliente_id\" uuid NOT NULL, \"tienda_id\" uuid NOT NULL, \"repartidor_id\" uuid, \"estado\" \"public\".\"estado_pedido\" NOT NULL DEFAULT 'creado', \"total\" numeric(10,2) NOT NULL, \"direccion_entrega\" character varying NOT NULL, \"notas\" text, \"creado_en\" TIMESTAMP NOT NULL DEFAULT now(), \"actualizado_en\" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT \"PK_af8d8b3d07fae559c37f56b3f43\" PRIMARY KEY (\"id\"))");
    await queryRunner.query("CREATE TABLE \"detalle_pedido\" (\"id\" uuid NOT NULL DEFAULT uuid_generate_v4(), \"pedido_id\" uuid NOT NULL, \"producto_id\" uuid NOT NULL, \"nombre_producto\" character varying NOT NULL, \"precio_unitario\" numeric(10,2) NOT NULL, \"cantidad\" integer NOT NULL, \"subtotal\" numeric(10,2) NOT NULL, CONSTRAINT \"PK_123bec7ab52f5db0a11766f87c0\" PRIMARY KEY (\"id\"))");
    await queryRunner.query("CREATE TYPE \"public\".\"tipo_evento\" AS ENUM('creado', 'estado_cambiado', 'asignado', 'incidencia')");
    await queryRunner.query("CREATE TABLE \"evento_pedido\" (\"id\" uuid NOT NULL DEFAULT uuid_generate_v4(), \"pedido_id\" uuid NOT NULL, \"tipo\" \"public\".\"tipo_evento\" NOT NULL, \"estado_anterior\" \"public\".\"estado_pedido\", \"estado_nuevo\" \"public\".\"estado_pedido\", \"detalle\" text, \"usuario_id\" uuid, \"fecha\" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT \"PK_aca5602d92ee5a159fb7ffb9ccf\" PRIMARY KEY (\"id\"))");
    await queryRunner.query("CREATE TYPE \"public\".\"estado_incidencia\" AS ENUM('abierta', 'resuelta')");
    await queryRunner.query("CREATE TABLE \"incidencia\" (\"id\" uuid NOT NULL DEFAULT uuid_generate_v4(), \"pedido_id\" uuid NOT NULL, \"reportado_por\" uuid NOT NULL, \"descripcion\" text NOT NULL, \"estado\" \"public\".\"estado_incidencia\" NOT NULL DEFAULT 'abierta', \"resolucion\" text, \"creado_en\" TIMESTAMP NOT NULL DEFAULT now(), \"actualizado_en\" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT \"PK_1e98587e9dc53e62e039e0dbabf\" PRIMARY KEY (\"id\"))");
    await queryRunner.query("CREATE TABLE \"resena\" (\"id\" uuid NOT NULL DEFAULT uuid_generate_v4(), \"pedido_id\" uuid NOT NULL, \"tienda_id\" uuid NOT NULL, \"cliente_id\" uuid NOT NULL, \"calificacion\" smallint NOT NULL, \"comentario\" text, \"creado_en\" TIMESTAMP NOT NULL DEFAULT now(), \"actualizado_en\" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT \"UQ_9c5cfd343e1d3b2e0d9452b8c66\" UNIQUE (\"pedido_id\"), CONSTRAINT \"PK_86a5436f2c16b141185f9263bfb\" PRIMARY KEY (\"id\"))");
    await queryRunner.query("ALTER TABLE \"tienda\" ADD CONSTRAINT \"FK_b95a2e0066b1e9304ff2f1f4043\" FOREIGN KEY (\"propietario_id\") REFERENCES \"usuario\"(\"id\") ON DELETE NO ACTION ON UPDATE NO ACTION");
    await queryRunner.query("ALTER TABLE \"producto\" ADD CONSTRAINT \"FK_71de133b6691b50aedb5b6a570d\" FOREIGN KEY (\"tienda_id\") REFERENCES \"tienda\"(\"id\") ON DELETE CASCADE ON UPDATE NO ACTION");
    await queryRunner.query("ALTER TABLE \"direccion\" ADD CONSTRAINT \"FK_2c5855a442b025a6076018deba6\" FOREIGN KEY (\"usuario_id\") REFERENCES \"usuario\"(\"id\") ON DELETE CASCADE ON UPDATE NO ACTION");
    await queryRunner.query("ALTER TABLE \"pedido\" ADD CONSTRAINT \"FK_ab19fb380d17682f87649eded89\" FOREIGN KEY (\"cliente_id\") REFERENCES \"usuario\"(\"id\") ON DELETE NO ACTION ON UPDATE NO ACTION");
    await queryRunner.query("ALTER TABLE \"pedido\" ADD CONSTRAINT \"FK_bb47f4d8a0e65ebee64a079e618\" FOREIGN KEY (\"tienda_id\") REFERENCES \"tienda\"(\"id\") ON DELETE NO ACTION ON UPDATE NO ACTION");
    await queryRunner.query("ALTER TABLE \"pedido\" ADD CONSTRAINT \"FK_1e1f4a8b3eadf81ef60682db790\" FOREIGN KEY (\"repartidor_id\") REFERENCES \"usuario\"(\"id\") ON DELETE NO ACTION ON UPDATE NO ACTION");
    await queryRunner.query("ALTER TABLE \"detalle_pedido\" ADD CONSTRAINT \"FK_17fc57ebe34e3bcf93c7ff79673\" FOREIGN KEY (\"pedido_id\") REFERENCES \"pedido\"(\"id\") ON DELETE CASCADE ON UPDATE NO ACTION");
    await queryRunner.query("ALTER TABLE \"detalle_pedido\" ADD CONSTRAINT \"FK_c5bc9bfea7770ba12a9431904f3\" FOREIGN KEY (\"producto_id\") REFERENCES \"producto\"(\"id\") ON DELETE NO ACTION ON UPDATE NO ACTION");
    await queryRunner.query("ALTER TABLE \"evento_pedido\" ADD CONSTRAINT \"FK_185c71cf18455d6c6799a72e3d8\" FOREIGN KEY (\"pedido_id\") REFERENCES \"pedido\"(\"id\") ON DELETE CASCADE ON UPDATE NO ACTION");
    await queryRunner.query("ALTER TABLE \"evento_pedido\" ADD CONSTRAINT \"FK_530a59211525eee6c591b0d2d19\" FOREIGN KEY (\"usuario_id\") REFERENCES \"usuario\"(\"id\") ON DELETE NO ACTION ON UPDATE NO ACTION");
    await queryRunner.query("ALTER TABLE \"incidencia\" ADD CONSTRAINT \"FK_7e44b7fd67f2ba738e201820e01\" FOREIGN KEY (\"pedido_id\") REFERENCES \"pedido\"(\"id\") ON DELETE CASCADE ON UPDATE NO ACTION");
    await queryRunner.query("ALTER TABLE \"incidencia\" ADD CONSTRAINT \"FK_cb51772a7e6e4bcc038a599f163\" FOREIGN KEY (\"reportado_por\") REFERENCES \"usuario\"(\"id\") ON DELETE NO ACTION ON UPDATE NO ACTION");
    await queryRunner.query("ALTER TABLE \"resena\" ADD CONSTRAINT \"FK_9c5cfd343e1d3b2e0d9452b8c66\" FOREIGN KEY (\"pedido_id\") REFERENCES \"pedido\"(\"id\") ON DELETE CASCADE ON UPDATE NO ACTION");
    await queryRunner.query("ALTER TABLE \"resena\" ADD CONSTRAINT \"FK_9f1c5fa73cf1a5575d86b62ba4b\" FOREIGN KEY (\"tienda_id\") REFERENCES \"tienda\"(\"id\") ON DELETE CASCADE ON UPDATE NO ACTION");
    await queryRunner.query("ALTER TABLE \"resena\" ADD CONSTRAINT \"FK_fcc80fcdb97e57727a53392e626\" FOREIGN KEY (\"cliente_id\") REFERENCES \"usuario\"(\"id\") ON DELETE NO ACTION ON UPDATE NO ACTION");
  }

  async down(queryRunner) {
    await queryRunner.query("ALTER TABLE \"resena\" DROP CONSTRAINT \"FK_fcc80fcdb97e57727a53392e626\"");
    await queryRunner.query("ALTER TABLE \"resena\" DROP CONSTRAINT \"FK_9f1c5fa73cf1a5575d86b62ba4b\"");
    await queryRunner.query("ALTER TABLE \"resena\" DROP CONSTRAINT \"FK_9c5cfd343e1d3b2e0d9452b8c66\"");
    await queryRunner.query("ALTER TABLE \"incidencia\" DROP CONSTRAINT \"FK_cb51772a7e6e4bcc038a599f163\"");
    await queryRunner.query("ALTER TABLE \"incidencia\" DROP CONSTRAINT \"FK_7e44b7fd67f2ba738e201820e01\"");
    await queryRunner.query("ALTER TABLE \"evento_pedido\" DROP CONSTRAINT \"FK_530a59211525eee6c591b0d2d19\"");
    await queryRunner.query("ALTER TABLE \"evento_pedido\" DROP CONSTRAINT \"FK_185c71cf18455d6c6799a72e3d8\"");
    await queryRunner.query("ALTER TABLE \"detalle_pedido\" DROP CONSTRAINT \"FK_c5bc9bfea7770ba12a9431904f3\"");
    await queryRunner.query("ALTER TABLE \"detalle_pedido\" DROP CONSTRAINT \"FK_17fc57ebe34e3bcf93c7ff79673\"");
    await queryRunner.query("ALTER TABLE \"pedido\" DROP CONSTRAINT \"FK_1e1f4a8b3eadf81ef60682db790\"");
    await queryRunner.query("ALTER TABLE \"pedido\" DROP CONSTRAINT \"FK_bb47f4d8a0e65ebee64a079e618\"");
    await queryRunner.query("ALTER TABLE \"pedido\" DROP CONSTRAINT \"FK_ab19fb380d17682f87649eded89\"");
    await queryRunner.query("ALTER TABLE \"direccion\" DROP CONSTRAINT \"FK_2c5855a442b025a6076018deba6\"");
    await queryRunner.query("ALTER TABLE \"producto\" DROP CONSTRAINT \"FK_71de133b6691b50aedb5b6a570d\"");
    await queryRunner.query("ALTER TABLE \"tienda\" DROP CONSTRAINT \"FK_b95a2e0066b1e9304ff2f1f4043\"");
    await queryRunner.query("DROP TABLE \"resena\"");
    await queryRunner.query("DROP TABLE \"incidencia\"");
    await queryRunner.query("DROP TYPE \"public\".\"estado_incidencia\"");
    await queryRunner.query("DROP TABLE \"evento_pedido\"");
    await queryRunner.query("DROP TYPE \"public\".\"tipo_evento\"");
    await queryRunner.query("DROP TABLE \"detalle_pedido\"");
    await queryRunner.query("DROP TABLE \"pedido\"");
    await queryRunner.query("DROP TYPE \"public\".\"estado_pedido\"");
    await queryRunner.query("DROP TABLE \"direccion\"");
    await queryRunner.query("DROP TABLE \"producto\"");
    await queryRunner.query("DROP TABLE \"tienda\"");
    await queryRunner.query("DROP TABLE \"usuario\"");
    await queryRunner.query("DROP TYPE \"public\".\"usuario_rol_enum\"");
  }
}
