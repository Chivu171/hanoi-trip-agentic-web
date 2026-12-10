/**
 * Lets a place's panel open a tour and a tour's panel open a place without either
 * knowing the other's class. The app attaches both panels after building them.
 */
export class DetailRouter {
  attach({ place, tour }) {
    this.place = place;
    this.tour = tour;
  }

  openPlace(id) {
    this.place.open(id);
  }

  openTour(id, range) {
    this.tour.open(id, range);
  }
}
