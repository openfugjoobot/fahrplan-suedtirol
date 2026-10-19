export interface Stop {
  id: string;
  name: string;
  place?: string;
  coords?: string;
  /** EFA MOT list, e.g. "0,5,6" */
  modes?: string;
}

export interface Platform {
  name: string;
  area: string;
  gid: string;
  stopId: string;
  coords?: string;
}
