import { Mecanico } from "../models/Mecanico.js";
import { SesionTrabajo } from "../models/SesionTrabajo.js";
import { Ticket } from "../models/Ticket.js"; // Necesario para popular datos

// (Sin cambios - Corregido en Paso 14.4.1)
export const listarMecanicos = async (req, res) => {
  try {
    const mecanicosConDetalles = await Mecanico.aggregate([
      // Paso 1: $lookup
      {
        $lookup: {
          from: "sesiontrabajos",
          let: { mecanicoId: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$mecanico_id", "$$mecanicoId"] },
                    { $in: ["$estado", ["asignada", "iniciada", "en_pausa"]] },
                  ],
                },
              },
            },
            { $sort: { createdAt: 1 } },
            {
              $lookup: {
                from: "tickets",
                localField: "ticket_id",
                foreignField: "_id",
                as: "ticket_info",
              },
            },
            {
              $unwind: {
                path: "$ticket_info",
                preserveNullAndEmptyArrays: true,
              },
            },
          ],
          as: "sesiones_todas",
        },
      },
      // Paso 2: $addFields
      {
        $addFields: {
          sesion_activa: {
            $arrayElemAt: [
              {
                $filter: {
                  input: "$sesiones_todas",
                  as: "sesion",
                  cond: {
                    $in: ["$$sesion.estado", ["iniciada", "en_pausa"]],
                  },
                },
              },
              0,
            ],
          },
          carga_actual_real: { $size: "$sesiones_todas" },
        },
      },
      // Paso 3: $addFields (Tiempo restante)
      {
        $addFields: {
          tiempo_restante: {
            $cond: {
              if: "$sesion_activa",
              then: {
                $ceil: {
                  $max: [
                    0,
                    {
                      $subtract: [
                        {
                          $ifNull: [
                            "$sesion_activa.tiempo_estimado_min",
                            25,
                          ],
                        },
                        {
                          $divide: [
                            {
                              $subtract: [
                                new Date(),
                                "$sesion_activa.inicio",
                              ],
                            },
                            60000,
                          ],
                        },
                      ],
                    },
                  ],
                },
              },
              else: 0,
            },
          },
        },
      },
      // Paso 4: $project (CORREGIDO)
      {
        $project: {
          carga_actual: "$carga_actual_real",
          nombre: 1,
          especialidad: 1,
          estado: 1,
          telefono_contacto: 1,
          carga_historica_periodo: 1,
          fecha_reinicio_carga: 1,
          sesion_activa: 1,
          tiempo_restante: 1,
          tiene_sesion_activa: { $gt: ["$carga_actual_real", 0] },
        },
      },
    ]);

    res.render("mecanicos", {
      mecanicos: mecanicosConDetalles,
      titulo: "Gestión de Mecánicos",
    });
  } catch (error) {
    console.error("Error al listar mecanicos:", error);
    res.status(500).render("error", {
      error: "Error al cargar la pagina de mecanicos: " + error.message,
      titulo: "Error",
    });
  }
};

// (Sin cambios - Corregido en Paso 9.3.2)
export const cambiarEstado = async (req, res) => {
  try {
    const { mecanicoId, estado, comentario } = req.body;
    const mecanico = await Mecanico.findById(mecanicoId);

    if (!mecanico) {
      throw new Error(`Mecánico con ID '${mecanicoId}' no encontrado.`);
    }

    switch (estado) {
      case "en_pausa":
        await mecanico.marcarEnPausa();
        await mecanico.save();
        break;
      case "ausente":
        mecanico.estado = "ausente";
        await mecanico.save();
        break;
      case "libre":
        await mecanico.reanudar();
        await mecanico.save();
        break;
      default:
        if (estado !== "ocupado") {
          throw new Error(`El estado '${estado}' no es válido desde gestión.`);
        }
    }
    res.redirect("/mecanicos");
  } catch (error) {
    console.error("Error al cambiar estado:", error);
    res.status(500).render("error", {
      error: `Error al cambiar estado del mecanico: ${error.message}`,
      titulo: "Error",
    });
  }
};



/**
 * MUESTRA el panel de simulación de un mecánico.
 */
export const mostrarPanelMecanico = async (req, res) => {
  try {
    const mecanicoId = req.params.id;
    const mecanico = await Mecanico.findById(mecanicoId);

    if (!mecanico) {
      throw new Error("Mecánico no encontrado");
    }

    // Buscamos sesiones 'asignada', 'iniciada', o 'en_pausa'
    const sesiones = await SesionTrabajo.find({
      mecanico_id: mecanicoId,
      estado: { $in: ["asignada", "iniciada", "en_pausa"] }, // <-- AÑADIDO 'asignada'
    })
      .populate("ticket_id")
      .sort({ createdAt: 1 }); // FIFO

    res.render("mecanico_panel", {
      titulo: `Panel de ${mecanico.nombre}`,
      mecanico: mecanico,
      sesiones: sesiones,
    });
  } catch (error) {
    res.status(500).render("error", {
      error: error.message,
      titulo: "Error",
    });
  }
};

/**
 * EJECUTA una acción (Iniciar, Finalizar, Pausar, Reanudar).
 */
export const ejecutarAccionSesion = async (req, res) => {
  const { sesionId, mecanicoId, accion, motivo, tipo_pausa } = req.body;

  try {
    const sesion = await SesionTrabajo.findById(sesionId);
    if (!sesion) {
      throw new Error("Sesión de trabajo no encontrada");
    }

    // Usamos los métodos del modelo 'SesionTrabajo'
    switch (accion) {
      case "iniciar": // <-- NUEVO CASO
        await sesion.iniciar();
        break;
      case "finalizar":
        await sesion.finalizar();
        break;
      case "pausar":
        if (!motivo || !tipo_pausa) {
          throw new Error("El tipo de pausa y el motivo son obligatorios.");
        }
        await sesion.pausar(tipo_pausa, motivo);
        break;
      case "reanudar":
        await sesion.reanudar();
        break;
      default:
        throw new Error("Acción desconocida.");
    }

    res.redirect(`/mecanicos/panel/${mecanicoId}`);
  } catch (error) {
    res.status(500).render("error", {
      error: error.message,
      titulo: "Error en Acción",
    });
  }
};

