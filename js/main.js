import { SkyModel } from './lib/SkyModel.js';
import { SkyView } from './lib/SkyView.js';
import { SkyController } from './lib/SkyController.js';

document.addEventListener('DOMContentLoaded', () => {
    const model = new SkyModel();
    const view = new SkyView('#main');
    const controller = new SkyController(model, view);
});