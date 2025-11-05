import express from "express";
// Importamos los nuevos controladores
import {
  listarMecanicos,
  cambiarEstado,
  mostrarPanelMecanico,
  ejecutarAccionSesion,
} from "../controllers/mecanicoController.js";

// Importamos modelos para la API
import { Mecanico } from "../models/Mecanico.js";
import { SesionTrabajo } from "../models/SesionTrabajo.js";

const router = express.Router();

// --- Rutas de Vistas ---
router.get("/", listarMecanicos);
router.post("/estado", cambiarEstado);
router.get("/panel/:id", mostrarPanelMecanico);
router.post("/sesion/accion", ejecutarAccionSesion);

// --- Rutas de API ---

// API básica (sin cambios)
router.get("/api", async (req, res) => {
  try {
    const mecanicos = await Mecanico.find();
    res.json(mecanicos);
  } catch (error) {
    console.error("Error en API mecanicos:", error);
    res.status(500).json({ error: "Error al obtener mecanicos" });
  }
});


router.get("/api/detallados", async (req, res) => {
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
          // 'sesiones_todas: 0,' <-- ELIMINADO (Causa del error)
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

    res.json(mecanicosConDetalles);
  } catch (error) {
    console.error("Error en API mecanicos detallados:", error);
    res
      .status(500)
      .json({
        error: "Error al obtener mecanicos detallados: " + error.message,
      });
  }
});

export default router;
