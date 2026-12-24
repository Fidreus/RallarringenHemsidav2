/**
 * Härifrån skjuter grannkvarteren: trädgårdarna runt gatan och husen bortom den, så att något alltid syns över taken vart man än tittar.
 * Alla punkter ligger fritt från hus, bodar, träd och gator: verktyg/tablaprov.mjs mäter mot kartan, och att ingen bomb slår ut mitt i ansiktet på den som börjar titta över hela gatan. Världskoordinater [x, z] i meter.
 */
type P = readonly [number, number]
/** Bakom husen på gatan. */
export const TRADGARDAR: readonly P[] = [[-90, -12], [-88, 28], [-84, -46], [36, -10], [16, 30], [-30, 92], [-34, -114], [68, -40], [-60, -120], [-88, 53], [-16, 87]]
/** Kvarteren runt om, 130 till 260 meter från grönytan. */
export const RUNTOM: readonly P[] = [[-152, 30], [-168, -70], [-140, -160], [-50, -190], [20, -215], [70, -255], [215, -110], [160, -40], [130, 30], [95, 92], [60, 150], [-20, 172], [-92, 192], [-158, 142], [-196, 92], [195, 60], [-215, -10]]
/** Långt bort, i andra delar av staden: små gnistor över skogen och taken, mest för den som ser ner över hela gatan. */
export const LANGTBORT: readonly P[] = [[-420, 90], [-520, 330], [-260, 480], [40, 560], [330, 430], [-640, -140], [480, 160], [-380, -420], [160, -520]]
