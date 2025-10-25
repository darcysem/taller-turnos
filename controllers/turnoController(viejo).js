// import { Turno } from "../models/Turno.js";

// export const listarTurnos = async (req, res) => {
//   const turnos = await Turno.find();
//   res.render("recepcionista", { turnos, mecanicos: req.mecanicos || [] });
// };

// export const registrarTurno = async (req, res) => {
//   try {
//     const { cliente, mecanico, fechaHora } = req.body;
//     await Turno.create({ cliente, mecanico, fechaHora });
//     res.redirect("/");
//   } catch (error) {
//     console.error("Error al registrar turno:", error);
//     res.status(500).send("Error al registrar el turno");
//   }
// };
