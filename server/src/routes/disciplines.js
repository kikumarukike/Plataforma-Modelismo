import express from 'express';
import { Discipline } from '../models/Discipline.js';

export const disciplinesRouter = express.Router();

disciplinesRouter.get('/', async (req, res, next) => {
  try {
    const disciplines = await Discipline.find().sort('name');
    res.json(disciplines);
  } catch (error) {
    next(error);
  }
});

disciplinesRouter.post('/', async (req, res, next) => {
  try {
    const discipline = await Discipline.create(req.body);
    res.status(201).json(discipline);
  } catch (error) {
    next(error);
  }
});
