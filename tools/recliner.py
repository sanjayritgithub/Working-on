"""Run from project root using blender -b -P tools/recliner.py."""
import bpy,os
bpy.ops.wm.read_factory_settings(use_empty=True)
def material(name,color,rough,metal):
 m=bpy.data.materials.new(name);m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF')
 for k,v in [('Base Color',color),('Metallic',metal),('Roughness',rough)]:p.inputs[k].default_value=v
 return m
leather=material('Oxblood grain',(.122,.018,.035,1),.49,.035)
trim=material('Champagne piping',(.58,.33,.15,1),.29,.75)
dark=material('Cup insert',(.005,.004,.006,1),.48,.3)
def cushion(x,y,z,w,d,h,r,m):
 bpy.ops.mesh.primitive_cube_add(location=(x,y,z))
 o=bpy.context.object;o.dimensions=(w,d,h);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 b=o.modifiers.new('Rolled edge','BEVEL');b.width=r;b.segments=3
 o.modifiers.new('Normals','WEIGHTED_NORMAL');o.data.materials.append(m)
for sign in [-1,1]:
 x=sign*.341
 cushion(x,0,.694,.127,.67,.078,.036,leather)
 cushion(x,0,.662,.122,.655,.009,.004,trim)
 bpy.ops.mesh.primitive_cylinder_add(vertices=20,radius=.046,depth=.008,location=(x,.217,.736))
 bpy.context.object.data.materials.append(dark)
 bpy.ops.mesh.primitive_torus_add(major_segments=20,minor_segments=6,major_radius=.047,minor_radius=.005,location=(x,.217,.741))
 bpy.context.object.data.materials.append(trim)
cushion(0,-.184,1.046,.51,.114,.193,.054,leather)
cushion(0,-.211,1.046,.52,.04,.2,.019,trim)
bpy.ops.object.select_all(action='SELECT')
for obj in list(bpy.context.selected_objects):
 bpy.context.view_layer.objects.active=obj
 for mod in list(obj.modifiers):bpy.ops.object.modifier_apply(modifier=mod.name)
bpy.ops.object.join();bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
bpy.ops.export_scene.gltf(filepath=os.path.abspath('static/models/lounge.glb'),export_format='GLB')
