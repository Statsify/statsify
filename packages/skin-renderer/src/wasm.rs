use std::cell::{OnceCell, RefCell};
use std::collections::HashMap;

use futures_channel::oneshot;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use wasm_bindgen_futures::{future_to_promise, js_sys, spawn_local, wasm_bindgen};
use winit::dpi::LogicalSize;
use winit::event::{DeviceEvent, Event, MouseButton, WindowEvent};
use winit::event_loop::{EventLoop, EventLoopProxy, EventLoopWindowTarget};
use winit::platform::web::{EventLoopExtWebSys, WindowBuilderExtWebSys};
use winit::window::{Window, WindowBuilder, WindowId};

use crate::error::{finite_yaw, Error, Result};
use crate::model::{Model, ModelKind, ModelOuterLayer};
use crate::pose::Pose;
use crate::renderer::wasm::WasmBackend;
use crate::renderer::{Frame, LoadOptions, SkinRenderer};

thread_local! {
  // The winit event loop owns itself once it runs, so messages wait here for its next turn
  static MESSAGE_QUEUE: RefCell<Vec<Message>> = const { RefCell::new(Vec::new()) };
  static EVENT_LOOP: OnceCell<EventLoopProxy<()>> = const { OnceCell::new() };
}

fn send(message: Message) {
  MESSAGE_QUEUE.with_borrow_mut(|queue| queue.push(message));
  // winit runs the loop inside the wake, so it waits for the caller's script: a canvas the
  // script registers and then removes isn't found, rather than drawn off the page
  spawn_local(async { wake() });
}

// The event loop sleeps until an event. Messages from before it runs wait for its first turn.
fn wake() {
  EVENT_LOOP.with(|proxy| {
    if let Some(proxy) = proxy.get() {
      let _ = proxy.send_event(());
    }
  });
}

type Loaded = oneshot::Sender<std::result::Result<(), JsError>>;

enum Message {
  RegisterCanvas(String),
  RendererReady {
    window_id: WindowId,
    renderer: Result<Box<SkinRenderer<WasmBackend>>>,
  },
  RenderSkin {
    canvas_id: String,
    model: JsModel,
    loaded: Loaded,
  },
  SetYaw {
    canvas_id: String,
    yaw: f32,
  },
  UnregisterCanvas(String),
}

#[wasm_bindgen(js_name = SkinMessenger)]
pub struct JsMessenger;

#[wasm_bindgen(js_class = SkinMessenger)]
impl JsMessenger {
  #[wasm_bindgen(js_name = registerCanvas)]
  pub fn register_canvas(canvas_id: String) {
    send(Message::RegisterCanvas(canvas_id));
  }

  /// Resolves once the canvas shows the skin, and rejects when it can't be drawn: a bad
  /// texture, or a browser with neither WebGPU nor WebGL.
  #[wasm_bindgen(js_name = renderSkin, unchecked_return_type = "Promise<void>")]
  pub fn render_skin(
    canvas_id: String,
    bytes: Vec<u8>,
    slim: bool,
    extruded: bool,
    options: Option<RenderOptions>,
  ) -> js_sys::Promise {
    let (loaded, rx) = oneshot::channel();

    match JsModel::new(bytes, slim, extruded, options) {
      Ok(model) => send(Message::RenderSkin {
        canvas_id,
        model,
        loaded,
      }),
      Err(error) => {
        let _ = loaded.send(Err(error));
      }
    }

    future_to_promise(async move {
      match rx.await {
        Ok(result) => result.map(|()| JsValue::UNDEFINED).map_err(JsValue::from),
        Err(_) => Err(JsError::new("The canvas was rendered again or unregistered").into()),
      }
    })
  }

  /// Turns the camera to `yaw` radians around the player.
  #[wasm_bindgen(js_name = setYaw)]
  pub fn set_yaw(canvas_id: String, yaw: f64) -> std::result::Result<(), JsError> {
    send(Message::SetYaw {
      canvas_id,
      yaw: finite_yaw(yaw)?,
    });

    Ok(())
  }

  #[wasm_bindgen(js_name = unregisterCanvas)]
  pub fn unregister_canvas(canvas_id: String) {
    send(Message::UnregisterCanvas(canvas_id));
  }
}

struct JsModel {
  bytes: Vec<u8>,
  model_kind: ModelKind,
  model_outer_layer: ModelOuterLayer,
  cape: Option<Vec<u8>>,
  yaw: Option<f32>,
  pose: Pose,
}

impl JsModel {
  fn new(
    bytes: Vec<u8>,
    slim: bool,
    extruded: bool,
    options: Option<RenderOptions>,
  ) -> std::result::Result<Self, JsError> {
    let model_kind = if slim {
      ModelKind::Slim
    } else {
      ModelKind::Classic
    };

    let model_outer_layer = if extruded {
      ModelOuterLayer::D3
    } else {
      ModelOuterLayer::D2
    };

    let (cape, yaw, pose) = match options {
      Some(options) => (
        options.cape(),
        options.yaw().map(finite_yaw).transpose()?,
        options
          .pose()
          .map(|pose| {
            pose
              .parse()
              .map_err(|_| JsError::new(&format!("Unknown pose: {pose}")))
          })
          .transpose()?,
      ),
      None => (None, None, None),
    };

    Ok(Self {
      bytes,
      model_kind,
      model_outer_layer,
      cape,
      yaw,
      pose: pose.unwrap_or_default(),
    })
  }

  fn load(self, renderer: &mut SkinRenderer<WasmBackend>) -> Result<Model> {
    let model = renderer.load_skin(
      &self.bytes,
      self.model_kind,
      self.model_outer_layer,
      LoadOptions {
        cape: self.cape.as_deref(),
        pose: self.pose,
        ..Default::default()
      },
    )?;

    if let Some(yaw) = self.yaw {
      renderer.set_yaw(yaw);
    }

    renderer.frame(&model);
    renderer.window().request_redraw();

    Ok(model)
  }
}

// Shaped like the native renderer's options.
// The package's wasm.d.ts repeats the public API for typechecks that run before a build.
#[wasm_bindgen(typescript_custom_section)]
const RENDER_OPTIONS: &str = r#"
export interface RenderOptions {
  /** Cape texture (PNG). */
  cape?: Uint8Array;
  /** Camera angle around the player in radians: 0 faces the front, π the back. Defaults to -0.3. */
  yaw?: number;
  pose?: "standing" | "punch" | "sneak" | "jump" | "swim" | "fly";
}
"#;

#[wasm_bindgen]
extern "C" {
  #[wasm_bindgen(typescript_type = "RenderOptions")]
  pub type RenderOptions;

  #[wasm_bindgen(method, getter)]
  fn cape(this: &RenderOptions) -> Option<Vec<u8>>;

  #[wasm_bindgen(method, getter)]
  fn yaw(this: &RenderOptions) -> Option<f64>;

  #[wasm_bindgen(method, getter)]
  fn pose(this: &RenderOptions) -> Option<String>;
}

#[wasm_bindgen(js_name = SkinRenderer)]
pub struct JsSkinRenderer {
  event_loop: EventLoop<()>,
}

#[wasm_bindgen(js_class = SkinRenderer)]
impl JsSkinRenderer {
  /// Throws when the page already has an event loop, since winit allows one.
  #[wasm_bindgen(constructor)]
  pub fn new() -> std::result::Result<JsSkinRenderer, JsError> {
    Ok(Self {
      event_loop: EventLoop::new()?,
    })
  }

  pub fn run(self) {
    let mut canvases = HashMap::<String, Canvas>::new();

    EVENT_LOOP.with(|proxy| {
      let _ = proxy.set(self.event_loop.create_proxy());
    });

    self.event_loop.spawn(move |event, window_target| {
      for message in MESSAGE_QUEUE.take() {
        match message {
          Message::RegisterCanvas(canvas_id) => {
            // A failed registration must not leave the old canvas's renderer behind
            canvases.remove(&canvas_id);

            let Ok(window) = create_window(&canvas_id, window_target) else {
              continue;
            };

            canvases.insert(canvas_id, Canvas::new(window.id()));
            start_renderer(window);
          }
          Message::RendererReady {
            window_id,
            renderer,
          } => {
            let Some((canvas_id, canvas)) = canvases
              .iter_mut()
              .find(|(_, canvas)| canvas.window_id == window_id)
            else {
              continue;
            };

            match renderer {
              Ok(mut renderer) => {
                // The window's resizes before now went to no renderer, and the size it was
                // built with may be from before the browser laid the canvas out
                let size = renderer.window().inner_size();
                renderer.resize(size);
                canvas.renderer = Some(*renderer);

                if let Some((model, loaded)) = canvas.staged.take() {
                  canvas.load(model, loaded);
                }
              }
              Err(error) => {
                // Later renders to this canvas fail as unregistered
                let canvas_id = canvas_id.clone();

                if let Some((_, loaded)) =
                  canvases.remove(&canvas_id).and_then(|canvas| canvas.staged)
                {
                  let _ = loaded.send(Err(error.into()));
                }
              }
            }
          }
          Message::RenderSkin {
            canvas_id,
            model,
            loaded,
          } => match canvases.get_mut(&canvas_id) {
            Some(canvas) => canvas.load(model, loaded),
            None => {
              let _ = loaded.send(Err(Error::CanvasNotFound.into()));
            }
          },
          Message::SetYaw { canvas_id, yaw } => {
            let Some(canvas) = canvases.get_mut(&canvas_id) else {
              continue;
            };

            if let Some(renderer) = &mut canvas.renderer {
              renderer.set_yaw(yaw);
              renderer.window().request_redraw();
            } else if let Some((model, _)) = &mut canvas.staged {
              model.yaw = Some(yaw);
            }
          }
          Message::UnregisterCanvas(canvas_id) => {
            canvases.remove(&canvas_id);
          }
        }
      }

      match event {
        Event::WindowEvent {
          ref event,
          window_id,
        } => {
          let Some(canvas) = canvases
            .values_mut()
            .find(|canvas| canvas.window_id == window_id)
          else {
            return;
          };

          let Some(renderer) = &mut canvas.renderer else {
            return;
          };

          match event {
            WindowEvent::CloseRequested => {
              canvas.renderer = None;
              canvas.model = None;
              canvas.awaiting_frame = None;
            }
            WindowEvent::MouseInput {
              state,
              button: MouseButton::Left,
              ..
            } => renderer.process_mouse_input(state),
            WindowEvent::MouseWheel { delta, .. } => renderer.process_mouse_scroll(delta),
            WindowEvent::Resized(size) => {
              renderer.resize(*size);

              if let Some(model) = &canvas.model {
                renderer.frame(model);
                renderer.window().request_redraw();
              }
            }
            WindowEvent::RedrawRequested => {
              if let Some(model) = &canvas.model {
                renderer.update();

                match renderer.render(model) {
                  Ok(Frame::Presented) => {
                    if let Some(loaded) = canvas.awaiting_frame.take() {
                      let _ = loaded.send(Ok(()));
                    }
                  }
                  Ok(Frame::Dropped) => {}
                  Err(error) => match canvas.awaiting_frame.take() {
                    Some(loaded) => {
                      let _ = loaded.send(Err(error.into()));
                    }
                    None => tracing::error!("The skin renderer can't draw: {error}"),
                  },
                }
              }
            }
            _ => {}
          };
        }
        Event::DeviceEvent {
          event: DeviceEvent::MouseMotion { delta },
          ..
        } => {
          canvases
            .values_mut()
            .filter_map(|canvas| canvas.renderer.as_mut())
            .for_each(|renderer| renderer.process_mouse_movement(delta));
        }
        _ => {}
      }
    });
  }
}

struct Canvas {
  window_id: WindowId,
  renderer: Option<SkinRenderer<WasmBackend>>,
  // A model sent before the renderer was ready
  staged: Option<(JsModel, Loaded)>,
  model: Option<Model>,
  awaiting_frame: Option<Loaded>,
}

impl Canvas {
  fn new(window_id: WindowId) -> Self {
    Self {
      window_id,
      renderer: None,
      staged: None,
      model: None,
      awaiting_frame: None,
    }
  }

  fn load(&mut self, model: JsModel, loaded: Loaded) {
    let Some(renderer) = &mut self.renderer else {
      self.staged = Some((model, loaded));
      return;
    };

    match model.load(renderer) {
      Ok(model) => {
        self.model = Some(model);
        self.awaiting_frame = Some(loaded);
      }
      Err(error) => {
        let _ = loaded.send(Err(error.into()));
      }
    }
  }
}

fn create_window(canvas_id: &str, window_target: &EventLoopWindowTarget<()>) -> Result<Window> {
  let canvas: web_sys::HtmlCanvasElement = web_sys::window()
    .and_then(|window| window.document())
    .and_then(|document| document.get_element_by_id(canvas_id))
    .and_then(|canvas| canvas.dyn_into::<web_sys::HtmlCanvasElement>().ok())
    .ok_or(Error::CanvasNotFound)?;

  // Its laid-out size: wgpu sets its width and height to device pixels when it draws, so
  // those would grow a canvas registered again by the pixel ratio. A canvas under a hidden
  // parent has no layout yet, and its attributes are still the page's.
  let (width, height) = match (canvas.client_width(), canvas.client_height()) {
    (0, _) | (_, 0) => (canvas.width(), canvas.height()),
    (width, height) => (width as u32, height as u32),
  };

  let window = WindowBuilder::new()
    .with_inner_size(LogicalSize::new(width, height))
    .with_canvas(Some(canvas))
    // The page around the canvas takes the keyboard, so the canvas is no tab stop of its own
    .with_focusable(false)
    .with_decorations(false)
    .with_transparent(true)
    .build(window_target)?;

  Ok(window)
}

fn start_renderer(window: Window) {
  let window_id = window.id();

  spawn_local(async move {
    let renderer = SkinRenderer::new(window).await.map(Box::new);
    send(Message::RendererReady {
      window_id,
      renderer,
    });
  });
}

#[wasm_bindgen(start)]
pub fn start() {
  console_error_panic_hook::set_once();
  tracing_wasm::set_as_global_default();
}
