//! The host copies section data into this worker-local buffer, then requests a loft.
//! No input is executable and no borrowed mesh lives across a subsequent build.
mod shape;
use shape::*;
use std::cell::RefCell;

#[derive(Default)]
struct Buffers {
    rows: Vec<f64>,
    points: Vec<f32>,
    error: String,
}
thread_local! {static DATA:RefCell<Buffers>=RefCell::default();}

fn section(row: &[f64], kind: u32) -> Result<Profile> {
    match (kind, row) {
        (0, [dx, dy, h, wx, wy, chine, flare]) => {
            let p = |side: f64, z: f64, b: f64| {
                [wx + (dx - wx) * z, side * (wy + (dy - wy) * b), z * h]
            };
            let line = |start, end| Curve::Line { start, end };
            let mut edges = vec![line(p(-1., 0., 0.), p(1., 0., 0.))];
            for side in [1., -1.] {
                let (low, high) = (p(side, 0., 0.), p(side, 1., 1.));
                let (a, b) = if side > 0. { (low, high) } else { (high, low) };
                if *chine > 0. {
                    let k = p(side, *chine, *flare);
                    edges.extend([line(a, k), line(k, b)]);
                } else {
                    edges.push(Curve::Nurbs {
                        degree: 2,
                        points: [a, p(side, 0.36, *flare), b]
                            .map(|[x, y, z]| [x, y, z, 1.])
                            .to_vec(),
                        knots: vec![0., 0., 0., 1., 1., 1.],
                    });
                }
                if side > 0. {
                    edges.push(line(high, p(-1., 1., 1.)));
                }
            }
            Ok(edges)
        }
        (1, [x, y, z, l, w, r]) if *l > 2. * r && *w > 2. * r && *r >= 0. => {
            Ok(Frame::at([*x, *y, *z]).outline(*l, *w, *r))
        }
        (2, [x, y, z, r]) if *r > 0. => Ok(Frame::at([*x, *y, *z]).circle(*r)),
        (3, points) if points.len() >= 9 && points.len() % 3 == 0 => Ok(polygon(
            &points
                .chunks_exact(3)
                .map(|p| [p[0], p[1], p[2]])
                .collect::<Vec<_>>(),
        )),
        _ => Err("Invalid section dimensions".into()),
    }
}
#[no_mangle]
pub extern "C" fn input(size: usize) -> *mut f64 {
    if size > 16384 {
        return std::ptr::null_mut();
    }
    DATA.with_borrow_mut(|b| {
        b.rows.resize(size, 0.);
        b.rows.as_mut_ptr()
    })
}
#[no_mangle]
pub extern "C" fn build(kind: u32, stride: usize, degree: u32, chord: f64, angle: f64) -> usize {
    DATA.with_borrow_mut(|data| {
        let Buffers {
            rows,
            points,
            error,
        } = data;
        points.clear();
        let result = (|| {
            if stride == 0
                || rows.len() % stride != 0
                || rows.len() / stride < 2
                || !rows.iter().all(|x| x.is_finite())
            {
                return Err("Invalid station list".into());
            }
            let profiles = rows
                .chunks_exact(stride)
                .map(|r| section(r, kind))
                .collect::<Result<Vec<_>>>()?;
            let body = skin(&profiles, degree)?;
            mesh(&body, points, chord, angle)
        })();
        match result {
            Ok(()) => points.len(),
            Err(e) => {
                *error = e;
                0
            }
        }
    })
}
#[no_mangle]
pub extern "C" fn coords() -> *const f32 {
    DATA.with_borrow(|b| b.points.as_ptr())
}
#[no_mangle]
pub extern "C" fn message() -> *const u8 {
    DATA.with_borrow(|b| b.error.as_ptr())
}
#[no_mangle]
pub extern "C" fn message_len() -> usize {
    DATA.with_borrow(|b| b.error.len())
}
