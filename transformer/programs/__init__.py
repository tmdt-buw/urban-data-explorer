from . import geography, observations, soil, bicycle, community, nitrogen, annual_statistics, hiking
PROGRAMS = {p.__name__.rsplit('.', 1)[-1]: p.transform for p in [geography, observations, soil, bicycle, community, nitrogen, annual_statistics, hiking]}
