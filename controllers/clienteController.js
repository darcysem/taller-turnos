import { Cliente } from "../models/Cliente.js";
// import {  registrarTurno } from "./turnoController.js";

let clientes = [];

export const mostrarFormulario = (req, res) => {
  res.render("cliente_form");
};

export const registrarCliente = (req, res) => {
  const { nombre, telefono, placa, servicio } = req.body;
  const nuevoCliente = new Cliente(nombre, telefono, placa, servicio);
  clientes.push(nuevoCliente);

  // Agrega un turno automático (puedes mejorar luego)
  agregarTurno(nuevoCliente, { nombre: "Carlos Pérez" });

  res.redirect("/");
};
