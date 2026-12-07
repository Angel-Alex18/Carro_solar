# Créditos, licencias y procedencia (SUB-01.10)

## Dependencias
| Paquete | Versión | Licencia | Uso |
|---|---|---|---|
| @babylonjs/core | 9.32.1 | Apache-2.0 | motor 3D |
| @babylonjs/loaders | 9.32.1 | Apache-2.0 | carga de GLB |
| vite | 8.3.5 | MIT | desarrollo y compilación (no se distribuye) |
| rolldown | 1.2.15 | MIT | empaquetador de Vite (no se distribuye) |
| lightningcss | 1.33.0 | MPL-2.0 | CSS de Vite (no se distribuye) |

Las licencias Apache-2.0 exigen conservar el aviso de copyright y la licencia al redistribuir el código compilado de Babylon (incluido en `dist/`).

## Modelos 3D (`public/modelos/`)
Los 29 archivos llevan en sus metadatos `asset.generator = "CarroSolar-STL2GLB"`: fueron **convertidos por el equipo** desde archivos STL.
Ni los STL originales ni su autoría/licencia están en el repositorio. Sin metadatos de copyright, texturas ni imágenes incrustadas.

**Acción pendiente del equipo**: indicar para cada pieza si el STL es de diseño propio o de un tercero (autor, enlace y licencia).
Hasta entonces la columna «Origen del STL» queda «Por confirmar» y los modelos no deberían publicarse fuera del curso.
La huella SHA-256 permite comprobar que el archivo publicado es el revisado.

| Archivo | Tamaño | Generador | SHA-256 (16) | Origen del STL |
|---|---|---|---|---|
| `01_bastidor_inferior.glb` | 305 KB | CarroSolar-STL2GLB | `6787f72d5be9a3a6` | Por confirmar |
| `02_jaula_antivuelco.glb` | 65 KB | CarroSolar-STL2GLB | `e61b408845b7ad97` | Por confirmar |
| `03_mamparos_estructurales.glb` | 76 KB | CarroSolar-STL2GLB | `58322f45e53af79b` | Por confirmar |
| `04_banera_habitaculo.glb` | 95 KB | CarroSolar-STL2GLB | `0a073153a43b8270` | Por confirmar |
| `05_asiento_cubo_carbono.glb` | 133 KB | CarroSolar-STL2GLB | `5526a7699019c4c1` | Por confirmar |
| `06_columna_cremallera_direccion.glb` | 33 KB | CarroSolar-STL2GLB | `bab36af227fe171a` | Por confirmar |
| `07_volante_f1_telemetria.glb` | 62 KB | CarroSolar-STL2GLB | `737da6614fa1f7e3` | Por confirmar |
| `08_tablero_y_pedales.glb` | 61 KB | CarroSolar-STL2GLB | `3122f76dea05618e` | Por confirmar |
| `09_suspension_delantera.glb` | 113 KB | CarroSolar-STL2GLB | `a8a357cf9683e541` | Por confirmar |
| `10_suspension_trasera.glb` | 113 KB | CarroSolar-STL2GLB | `e4ded45e78246a7f` | Por confirmar |
| `11_motor_brushless.glb` | 105 KB | CarroSolar-STL2GLB | `a3ce3b0b0094d8a2` | Por confirmar |
| `12_baterias_lifepo4.glb` | 80 KB | CarroSolar-STL2GLB | `c722a59b205f08c7` | Por confirmar |
| `13_controlador_mppt.glb` | 133 KB | CarroSolar-STL2GLB | `897d9362d1cdde79` | Por confirmar |
| `14_rueda_del_izq_caucho.glb` | 220 KB | CarroSolar-STL2GLB | `6496c6bdc85cd071` | Por confirmar |
| `14_rueda_del_izq_rin.glb` | 68 KB | CarroSolar-STL2GLB | `ef73f4ac5942cb64` | Por confirmar |
| `15_rueda_del_der_caucho.glb` | 220 KB | CarroSolar-STL2GLB | `f6253c0428db9296` | Por confirmar |
| `15_rueda_del_der_rin.glb` | 68 KB | CarroSolar-STL2GLB | `d25ce0058618cafa` | Por confirmar |
| `16_rueda_tras_izq_caucho.glb` | 220 KB | CarroSolar-STL2GLB | `99bc465bdb381798` | Por confirmar |
| `16_rueda_tras_izq_rin.glb` | 68 KB | CarroSolar-STL2GLB | `eec487e12bd23161` | Por confirmar |
| `17_rueda_tras_der_caucho.glb` | 220 KB | CarroSolar-STL2GLB | `5c725760961f5a82` | Por confirmar |
| `17_rueda_tras_der_rin.glb` | 68 KB | CarroSolar-STL2GLB | `798e8e21ff374905` | Por confirmar |
| `18_carroceria_catamaran.glb` | 1156 KB | CarroSolar-STL2GLB | `6c54e4231382a1d8` | Por confirmar |
| `19_cupula_cabina_canopy.glb` | 251 KB | CarroSolar-STL2GLB | `a122dbeb45eb4f34` | Por confirmar |
| `20_paneles_solares_busbars.glb` | 403 KB | CarroSolar-STL2GLB | `162366ce24af63e8` | Por confirmar |
| `20_paneles_solares_silicio.glb` | 224 KB | CarroSolar-STL2GLB | `c075a2f8e4207170` | Por confirmar |
| `21_aleron_trasero_naca.glb` | 234 KB | CarroSolar-STL2GLB | `3f16cb33f14ad23b` | Por confirmar |
| `22_difusor_venturi.glb` | 95 KB | CarroSolar-STL2GLB | `db6bbd2eea5e162e` | Por confirmar |
| `23_carenados_ruedas.glb` | 634 KB | CarroSolar-STL2GLB | `aaeb1363ac381fd8` | Por confirmar |
| `24_espejos_faros_pitot.glb` | 125 KB | CarroSolar-STL2GLB | `ae37e6383aaf5234` | Por confirmar |

## Otros recursos
- Sonido: sintetizado en tiempo real con Web Audio (`sim-audio.js`), sin archivos de audio.
- Texturas del suelo y de la pista: generadas por código (`DynamicTexture` en `app.js`).
- Bitácora del equipo: `bitacora/Bitacora_Carro_Deportivo_Solar.docx` (autoría del equipo, ver `Integrantes.txt`).
