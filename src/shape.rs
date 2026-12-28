//! Millimetres at 1:160. Local profile frames let the same loft build windows, cushions and motors.
pub use solidcore_ops::sweep::{loft, Curve};

pub use solidcore_ops::Body;
use solidcore_tess::{plan, MeshTolerance};
use std::f64::consts::{FRAC_PI_2, TAU};
pub type V = [f64; 3];
pub type Profile = Vec<Curve>;
pub type Result<T> = std::result::Result<T, String>;

pub fn err(e: impl std::fmt::Debug) -> String {
    format!("{e:?}")
}
pub fn add(a: V, b: V) -> V {
    std::array::from_fn(|i| a[i] + b[i])
}
pub fn mul(a: V, t: f64) -> V {
    a.map(|x| x * t)
}
pub fn cross([x, y, z]: V, [a, b, c]: V) -> V {
    [y * c - z * b, z * a - x * c, x * b - y * a]
}
pub fn unit(a: V) -> V {
    mul(a, 1. / a.iter().map(|v| v * v).sum::<f64>().sqrt())
}
pub const X: V = [1., 0., 0.];
pub const Y: V = [0., 1., 0.];
pub const Z: V = [0., 0., 1.];
#[derive(Clone, Copy)]
pub struct Frame {
    pub o: V,
    pub u: V,
    pub v: V,
    pub n: V,
}
impl Frame {
    pub fn new(o: V, u: V, n: V) -> Self {
        let u = unit(u);
        let n = unit(n);
        Self {
            o,
            u,
            v: cross(n, u),
            n,
        }
    }
    pub fn at(o: V) -> Self {
        Self::new(o, X, Z)
    }
    pub fn p(self, x: f64, y: f64, z: f64) -> V {
        add(
            self.o,
            add(mul(self.u, x), add(mul(self.v, y), mul(self.n, z))),
        )
    }
    pub fn shift(self, x: f64, y: f64, z: f64) -> Self {
        Self {
            o: self.p(x, y, z),
            ..self
        }
    }
    pub fn outline(self, l: f64, w: f64, r: f64) -> Profile {
        let a = l / 2. - r;
        let b = w / 2. - r;
        if r == 0. {
            return polygon(&[
                self.p(-a, -b, 0.),
                self.p(a, -b, 0.),
                self.p(a, b, 0.),
                self.p(-a, b, 0.),
            ]);
        }
        let mut edges = vec![];
        for (i, (x, y)) in [(1., 1.), (-1., 1.), (-1., -1.), (1., -1.)]
            .into_iter()
            .enumerate()
        {
            let t = i as f64 * FRAC_PI_2;
            edges.push(Curve::Arc {
                center: self.p(a * x, b * y, 0.),
                axis: self.n,
                reference: self.u,
                radius: r,
                start: t,
                end: t + FRAC_PI_2,
            });
            let (start, end) = if i % 2 == 0 {
                (
                    self.p(x * a, y * (b + r), 0.),
                    self.p(-x * a, y * (b + r), 0.),
                )
            } else {
                (
                    self.p(x * (a + r), y * b, 0.),
                    self.p(x * (a + r), -y * b, 0.),
                )
            };
            edges.push(Curve::Line { start, end });
        }
        edges
    }
    pub fn circle(self, r: f64) -> Profile {
        vec![Curve::Arc {
            center: self.o,
            axis: self.n,
            reference: self.u,
            radius: r,
            start: 0.,
            end: TAU,
        }]
    }
}
pub fn polygon(p: &[V]) -> Profile {
    p.iter()
        .enumerate()
        .map(|(i, &start)| Curve::Line {
            start,
            end: p[(i + 1) % p.len()],
        })
        .collect()
}
pub fn skin(rows: &[Profile], degree: u32) -> Result<Body> {
    loft(rows, degree, true).map_err(err)
}
pub fn mesh(body: &Body, out: &mut Vec<f32>, chord: f64, angle: f64) -> Result<()> {
    let (record, _) = body.to_record().map_err(err)?;
    let (plan, stats) = plan(
        &record,
        &MeshTolerance {
            chord,
            angle: Some(angle),
        },
        65.,
    )
    .map_err(err)?;
    let (mesh, failed) = plan.evaluate();
    if !failed.is_empty() || !stats.unmeshed.is_empty() || mesh.triangles.is_empty() {
        return Err("incomplete mesh".into());
    }
    for index in mesh.triangles.into_iter().flatten() {
        let p = mesh.positions[index as usize];
        out.extend([p.x as f32, p.y as f32, p.z as f32]);
    }
    Ok(())
}
