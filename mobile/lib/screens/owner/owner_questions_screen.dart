import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../widgets/questions_inbox.dart';

/// The shop's side of «اسأل عن القطعة».
class OwnerQuestionsScreen extends StatelessWidget {
  const OwnerQuestionsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final repo = context.read<Repository>();
    return QuestionsInbox(load: repo.ownerQuestions, answer: repo.answerOwnerQuestion);
  }
}
