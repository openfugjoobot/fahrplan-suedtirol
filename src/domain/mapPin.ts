export interface MapPin {
  id: string;
  name: string;
  place: string;
  coords: string;
  distance: number;
  /** EFA MOT list, e.g. "5". */
  mot: string;
}
