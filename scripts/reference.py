"""Generate independent DOP853 check values using eliminated scalar equations."""
import json
from pathlib import Path
import numpy as np
from scipy.integrate import solve_ivp

def derivative(t, state):
    a, b, u, v = state
    d = a - b
    denom = 3 - np.cos(2*d)
    du = (-3*9.81*np.sin(a) - 9.81*np.sin(a-2*b) - 2*np.sin(d)*(v*v+u*u*np.cos(d)))/denom
    dv = 2*np.sin(d)*(2*u*u+2*9.81*np.cos(a)+v*v*np.cos(d))/denom
    return [u, v, du, dv]

solution = solve_ivp(derivative, (0, 1), np.radians([120,160,0,0]), method="DOP853", rtol=2e-14, atol=1e-15, t_eval=[.25,.5,1.0])
Path("tests/reference.json").write_text(json.dumps(solution.y.T.tolist(), indent=2)+"\n")

